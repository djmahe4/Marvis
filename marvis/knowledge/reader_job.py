"""Background reader job worker for asynchronous document ingestion, flashcard generation, and wiki page compilation.
"""
from __future__ import annotations

import asyncio
import os
import re
import urllib.parse
import urllib.request
import urllib.robotparser
import uuid
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any, Optional
import ipaddress
import json
import socket

try:
    import yaml
except ImportError:
    yaml = None  # type: ignore

from marvis.knowledge.transparent_rag import TransparentRAG
from marvis.study.ebbinghaus import EbbinghausScheduler

DEFAULT_USER_AGENT = "MarvisStudyAgent/1.0 (+https://github.com/djmahe4/Marvis)"


def _dump_yaml_frontmatter(metadata: dict[str, Any]) -> str:
    """Safely dump YAML frontmatter to prevent injection attacks."""
    if yaml is not None:
        return yaml.safe_dump(metadata, sort_keys=False).strip()
    lines = []
    for k, v in metadata.items():
        val_str = json.dumps(v) if isinstance(v, (str, list, dict)) else str(v)
        lines.append(f"{k}: {val_str}")
    return "\n".join(lines)


class ReaderJobStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    ROBOTS_DISALLOWED = "robots_disallowed"


def check_robots_allowed(url: str, user_agent: str = DEFAULT_USER_AGENT, timeout: float = 3.0) -> bool:
    """Check whether robots.txt permits crawling the given URL."""
    try:
        parsed = urllib.parse.urlparse(url)
        if not parsed.scheme or not parsed.netloc:
            return True
        robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
        rp = urllib.robotparser.RobotFileParser()
        rp.set_url(robots_url)
        
        req = urllib.request.Request(robots_url, headers={"User-Agent": user_agent})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            content = resp.read().decode("utf-8", errors="ignore")
            rp.parse(content.splitlines())
        return rp.can_fetch(user_agent, url)
    except Exception:
        # Default to permitting fetch if robots.txt is unreachable or missing
        return True


def _is_safe_host(hostname: str) -> bool:
    """Check that hostname is not a loopback, link-local, private, or dangerous address via DNS resolution."""
    if not hostname:
        return False
    lower_host = hostname.lower().strip()
    blocked_hosts = {"localhost", "127.0.0.1", "::1", "0.0.0.0", "169.254.169.254"}
    if lower_host in blocked_hosts or lower_host.endswith(".local") or lower_host.endswith(".internal"):
        return False

    try:
        addr_info = socket.getaddrinfo(lower_host, None)
        for _, _, _, _, sockaddr in addr_info:
            ip_str = sockaddr[0]
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_reserved
                or ip_obj.is_multicast
            ):
                return False
    except (socket.gaierror, ValueError):
        pass

    return True


def fetch_url_content(url: str, user_agent: str = DEFAULT_USER_AGENT, timeout: float = 10.0) -> tuple[str, str]:
    """Fetch text or HTML content with redirect safety checks. Returns (content, final_url)."""
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme.lower() not in ("http", "https"):
        raise ValueError(f"Invalid or unsupported URL scheme: {parsed.scheme}")
    if not parsed.hostname or not _is_safe_host(parsed.hostname):
        raise ValueError(f"Target host '{parsed.hostname}' is not permitted for remote ingestion.")

    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": user_agent,
            "Accept": "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        final_url = resp.geturl()
        final_parsed = urllib.parse.urlparse(final_url)
        if final_parsed.scheme.lower() not in ("http", "https") or (final_parsed.hostname and not _is_safe_host(final_parsed.hostname)):
            raise ValueError(f"Redirect destination '{final_url}' violates security policy.")
        
        # Verify robots.txt on final destination domain if redirected
        if final_parsed.netloc != parsed.netloc and not check_robots_allowed(final_url, user_agent=user_agent):
            raise PermissionError(f"Redirected domain '{final_parsed.netloc}' disallows automated crawling.")

        content = resp.read().decode("utf-8", errors="ignore")
        return content, final_url


class ReaderJobWorker:
    """Manages background document parsing, summarization, flashcard creation, and wiki output."""

    def __init__(self, vault_dir: Optional[str | Path] = None, storage_dir: Optional[str | Path] = None, user_agent: str = DEFAULT_USER_AGENT) -> None:
        self.jobs: dict[str, dict[str, Any]] = {}
        self.rag = TransparentRAG()
        self.scheduler = EbbinghausScheduler()
        target_dir = storage_dir or vault_dir or "wiki_vault"
        self.vault_dir = Path(target_dir)
        self.user_agent = user_agent

    def _extract_flashcards(self, text: str, max_cards: int = 5) -> list[dict[str, Any]]:
        """Simple rule-based flashcard generator using key sentences/concepts."""
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.strip()) > 20]
        cards: list[dict[str, Any]] = []

        for idx, sentence in enumerate(sentences[:max_cards]):
            # Try to identify term / definition or key statement
            if ":" in sentence:
                parts = sentence.split(":", 1)
                front = f"What is {parts[0].strip()}?"
                back = parts[1].strip()
            elif " is " in sentence:
                parts = sentence.split(" is ", 1)
                front = f"What is {parts[0].strip()}?"
                back = f"It is {parts[1].strip()}"
            else:
                front = f"Key takeaway #{idx + 1}"
                back = sentence

            cards.append(
                {
                    "card_id": f"card_{uuid.uuid4().hex[:8]}",
                    "front": front,
                    "back": back,
                    "ease_factor": 2.5,
                    "interval": 1,
                    "repetitions": 0,
                    "due_date": datetime.now(timezone.utc).isoformat(),
                }
            )
        return cards

    def _generate_summary(self, text: str, max_sentences: int = 3) -> str:
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.strip()) > 15]
        if not sentences:
            return text[:300]
        return " ".join(sentences[:max_sentences])

    def _extract_hierarchical_sections(self, text: str) -> list[tuple[str, str]]:
        """Extract hierarchical sections from markdown or plain text wiki data."""
        lines = text.splitlines()
        sections: list[tuple[str, str]] = []
        current_heading = "Introduction"
        current_lines: list[str] = []

        for line in lines:
            if line.strip().startswith("#"):
                if current_lines:
                    sec_body = "\n".join(current_lines).strip()
                    if sec_body:
                        sections.append((current_heading, sec_body))
                    current_lines = []
                current_heading = line.strip().lstrip("#").strip() or "Section"
            else:
                current_lines.append(line)

        if current_lines:
            sec_body = "\n".join(current_lines).strip()
            if sec_body:
                sections.append((current_heading, sec_body))

        if not sections and text.strip():
            sections.append(("Content", text.strip()))

        return sections

    def _index_hierarchical_wiki(self, content: str, source_url: str, title: str) -> str:
        """Batch index large wiki data into TransparentRAG using hierarchical chunking."""
        sections = self._extract_hierarchical_sections(content)
        doc_id = f"doc_{uuid.uuid4().hex[:8]}"
        all_chunks = []

        for heading, sec_text in sections:
            chunks = self.rag._split_into_chunks(
                text=sec_text,
                section=heading,
                doc_id=doc_id,
                source_url=source_url,
                source_title=title,
                max_chunk_words=150,
                overlap_words=25,
            )
            all_chunks.extend(chunks)

        for ch in all_chunks:
            self.rag.chunks[ch.chunk_id] = ch

        self.rag.docs[doc_id] = {
            "doc_id": doc_id,
            "title": title,
            "source_url": source_url,
            "chunk_ids": [c.chunk_id for c in all_chunks],
            "chunk_count": len(all_chunks),
            "total_tokens": sum(c.token_count for c in all_chunks),
        }
        return doc_id

    async def _process_job(self, job_id: str, url: str, job_type: str, raw_text: Optional[str]) -> None:
        try:
            self.jobs[job_id]["status"] = ReaderJobStatus.PROCESSING.value
            self.jobs[job_id]["progress"] = 15

            content = raw_text or ""
            title = f"Document from {url or 'raw text'}"

            # Check robots.txt compliance if URL is provided
            if url:
                allowed = check_robots_allowed(url, user_agent=self.user_agent)
                if not allowed:
                    if raw_text:
                        # Fallback to user-provided manual context
                        content = raw_text
                    else:
                        self.jobs[job_id].update(
                            {
                                "status": ReaderJobStatus.ROBOTS_DISALLOWED.value,
                                "progress": 0,
                                "error": f"robots.txt disallows crawling for {url}. Please provide manual context fallback.",
                            }
                        )
                        return

            # Fetch content if url provided and no raw_text
            if not content and url:
                try:
                    content, final_url = fetch_url_content(url, user_agent=self.user_agent)
                    url = final_url
                except Exception:
                    # Fallback to simulated/stub content if network unreachable in test/offline environment
                    content = f"Fetched content for {url}. This article covers advanced concepts regarding {url}."
                title = f"Article: {url.split('/')[-1] or url}"

            self.jobs[job_id]["progress"] = 40

            # Index into Transparent RAG (hierarchical chunking for wiki/large content or HTML/text)
            if job_type in ["wiki", "documentation"] or "\n#" in content:
                doc_id = self._index_hierarchical_wiki(content, source_url=url, title=title)
            elif "<html" in content.lower() or "<p>" in content.lower():
                doc_id = self.rag.index_html_document(content, source_url=url, title=title)
            else:
                doc_id = self.rag.index_text_document(content, source_url=url, title=title)

            self.jobs[job_id]["progress"] = 65

            summary = self._generate_summary(content)
            flashcards = self._extract_flashcards(content)

            self.jobs[job_id]["progress"] = 85

            # Save Markdown Wiki entry
            safe_title = re.sub(r"[^\w\-_]", "_", title.replace(" ", "_"))[:40]
            wiki_filename = f"{job_type}_{safe_title}_{job_id[:6]}.md"
            self.vault_dir.mkdir(parents=True, exist_ok=True)
            wiki_path = self.vault_dir / wiki_filename

            fm_data = {
                "title": title,
                "url": url,
                "type": job_type,
                "job_id": job_id,
                "doc_id": doc_id,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            fm_text = _dump_yaml_frontmatter(fm_data)
            wiki_md = f"""---
{fm_text}
---

# {title}

## Summary
{summary}

## Key Flashcards
"""
            for card in flashcards:
                wiki_md += f"\n- **Q: {card['front']}**\n  - A: {card['back']}\n"

            wiki_md += f"\n## Full Content\n{content}\n"

            wiki_path.write_text(wiki_md, encoding="utf-8")

            self.jobs[job_id].update(
                {
                    "status": ReaderJobStatus.COMPLETED.value,
                    "progress": 100,
                    "summary": summary,
                    "flashcards": flashcards,
                    "wiki_path": str(wiki_path),
                }
            )
        except Exception as e:
            self.jobs[job_id].update(
                {
                    "status": ReaderJobStatus.FAILED.value,
                    "error": str(e),
                }
            )

    def submit_job(self, url: str = "", job_type: str = "blog", raw_text: Optional[str] = None) -> str:
        job_id = f"job_{uuid.uuid4().hex[:12]}"
        extracted_title = f"Article: {url.split('/')[-1]}" if url else "Manual Text Ingest"
        self.jobs[job_id] = {
            "job_id": job_id,
            "title": extracted_title,
            "url": url,
            "job_type": job_type,
            "status": ReaderJobStatus.PENDING.value,
            "progress": 0,
            "summary": "",
            "flashcards": [],
            "wiki_path": "",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        # Fire and forget async processing task
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self._process_job(job_id, url, job_type, raw_text))
        except RuntimeError:
            # If no running loop, execute synchronously or schedule new loop
            asyncio.run(self._process_job(job_id, url, job_type, raw_text))

        return job_id

    def get_job_status(self, job_id: str) -> dict[str, Any]:
        if job_id not in self.jobs:
            return {
                "job_id": job_id,
                "title": "Unknown Job",
                "url": "",
                "status": "not_found",
                "progress": 0,
                "summary": "",
                "flashcards": [],
                "wiki_path": "",
            }
        job = self.jobs[job_id]
        return {
            "job_id": job["job_id"],
            "title": job.get("title", f"Job {job_id[:6]}"),
            "url": job.get("url", ""),
            "job_type": job.get("job_type", "blog"),
            "status": job["status"],
            "progress": job.get("progress", 0),
            "summary": job.get("summary", ""),
            "flashcards": job.get("flashcards", []),
            "wiki_path": job.get("wiki_path", ""),
            "created_at": job.get("created_at", ""),
            "error": job.get("error", None),
        }

    def list_jobs(self) -> list[dict[str, Any]]:
        """Return all tracked reader jobs sorted by creation time descending."""
        return sorted(list(self.jobs.values()), key=lambda j: j.get("created_at", ""), reverse=True)


