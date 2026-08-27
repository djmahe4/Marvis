"""Transparent RAG module with section-aware chunking and explicit provenance.
"""
from __future__ import annotations

import math
import re
import uuid
from dataclasses import asdict, dataclass
from html.parser import HTMLParser
from typing import Any, Optional


@dataclass
class DocumentChunk:
    chunk_id: str
    doc_id: str
    text: str
    page_number: Optional[int] = None
    section: str = ""
    source_url: str = ""
    source_title: str = ""
    similarity_score: float = 0.0
    token_count: int = 0


class _SimpleHTMLSectionExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.sections: list[tuple[str, str]] = []  # (heading/section_name, text)
        self.current_heading = "Main"
        self.current_buffer: list[str] = []
        self._in_heading = False
        self._heading_buffer: list[str] = []
        self._ignored_tags = {"script", "style", "head", "noscript", "svg"}
        self._ignore_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        if tag.lower() in self._ignored_tags:
            self._ignore_depth += 1
            return
        if self._ignore_depth > 0:
            return

        if tag.lower() in {"h1", "h2", "h3", "h4", "h5", "h6"}:
            self._flush_buffer()
            self._in_heading = True
            self._heading_buffer = []
        elif tag.lower() in {"p", "section", "article", "div", "li"}:
            self.current_buffer.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in self._ignored_tags:
            self._ignore_depth = max(0, self._ignore_depth - 1)
            return
        if self._ignore_depth > 0:
            return

        if tag.lower() in {"h1", "h2", "h3", "h4", "h5", "h6"}:
            heading_text = " ".join("".join(self._heading_buffer).split()).strip()
            if heading_text:
                self.current_heading = heading_text
            self._in_heading = False
            self._heading_buffer = []
        elif tag.lower() in {"p", "section", "article", "div", "li", "br"}:
            self.current_buffer.append("\n")

    def handle_data(self, data: str) -> None:
        if self._ignore_depth > 0:
            return
        if self._in_heading:
            self._heading_buffer.append(data)
        else:
            self.current_buffer.append(data)

    def _flush_buffer(self) -> None:
        content = "".join(self.current_buffer).strip()
        if content:
            self.sections.append((self.current_heading, content))
        self.current_buffer = []

    def extract(self, html_content: str) -> list[tuple[str, str]]:
        self.feed(html_content)
        self._flush_buffer()
        return self.sections


class TransparentRAG:
    """In-memory vector/keyword chunk index with provenance reporting."""

    def __init__(self) -> None:
        self.chunks: dict[str, DocumentChunk] = {}
        self.docs: dict[str, dict[str, Any]] = {}

    @staticmethod
    def estimate_tokens(text: str) -> int:
        return max(1, len(re.findall(r"\w+|[^\w\s]", text)))

    @staticmethod
    def _tokenize(text: str) -> list[str]:
        return [w.lower() for w in re.findall(r"\b\w+\b", text) if len(w) > 1]

    def _split_into_chunks(
        self,
        text: str,
        section: str,
        doc_id: str,
        source_url: str,
        source_title: str,
        page_number: Optional[int] = None,
        max_chunk_words: int = 150,
        overlap_words: int = 25,
    ) -> list[DocumentChunk]:
        words = text.split()
        if not words:
            return []

        chunks: list[DocumentChunk] = []
        start = 0
        while start < len(words):
            end = min(start + max_chunk_words, len(words))
            chunk_words = words[start:end]
            chunk_text = " ".join(chunk_words).strip()
            if chunk_text:
                chunk_id = f"{doc_id}-{uuid.uuid4().hex[:8]}"
                chunks.append(
                    DocumentChunk(
                        chunk_id=chunk_id,
                        doc_id=doc_id,
                        text=chunk_text,
                        page_number=page_number,
                        section=section,
                        source_url=source_url,
                        source_title=source_title,
                        token_count=self.estimate_tokens(chunk_text),
                    )
                )
            if end >= len(words):
                break
            start += max(1, max_chunk_words - overlap_words)

        return chunks

    def index_html_document(self, html_content: str, source_url: str, title: str) -> str:
        """Parses sections (<section>, <p>, <h1>, <h2>), extracts clean text chunks, and indexes them."""
        doc_id = f"doc_{uuid.uuid4().hex[:10]}"
        extractor = _SimpleHTMLSectionExtractor()
        sections = extractor.extract(html_content)

        if not sections:
            clean_fallback = re.sub(r"<[^>]+>", " ", html_content)
            clean_fallback = " ".join(clean_fallback.split())
            if clean_fallback:
                sections = [("General", clean_fallback)]

        indexed_chunks: list[DocumentChunk] = []
        for idx, (section_title, section_text) in enumerate(sections, start=1):
            chunks = self._split_into_chunks(
                text=section_text,
                section=section_title or "General",
                doc_id=doc_id,
                source_url=source_url,
                source_title=title,
                page_number=idx,
            )
            indexed_chunks.extend(chunks)

        for chunk in indexed_chunks:
            self.chunks[chunk.chunk_id] = chunk

        self.docs[doc_id] = {
            "doc_id": doc_id,
            "title": title,
            "source_url": source_url,
            "chunk_ids": [c.chunk_id for c in indexed_chunks],
        }
        return doc_id

    def index_text_document(self, text: str, source_url: str, title: str) -> str:
        """Indexes a plain text document by paragraphs and sections."""
        doc_id = f"doc_{uuid.uuid4().hex[:10]}"
        paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
        if not paragraphs:
            paragraphs = [text.strip()] if text.strip() else []

        indexed_chunks: list[DocumentChunk] = []
        for idx, para in enumerate(paragraphs, start=1):
            chunks = self._split_into_chunks(
                text=para,
                section=f"Paragraph {idx}",
                doc_id=doc_id,
                source_url=source_url,
                source_title=title,
                page_number=idx,
            )
            indexed_chunks.extend(chunks)

        for chunk in indexed_chunks:
            self.chunks[chunk.chunk_id] = chunk

        self.docs[doc_id] = {
            "doc_id": doc_id,
            "title": title,
            "source_url": source_url,
            "chunk_ids": [c.chunk_id for c in indexed_chunks],
        }
        return doc_id

    def query_transparent(self, query: str, top_k: int = 3) -> dict[str, Any]:
        """Returns answer & list of chunks with exact score provenance, snippet, page/section, source_url."""
        query_tokens = set(self._tokenize(query))
        if not query_tokens or not self.chunks:
            return {"answer": "No relevant context found.", "chunks": []}

        scored_chunks: list[tuple[float, DocumentChunk]] = []
        for chunk in self.chunks.values():
            chunk_tokens = self._tokenize(chunk.text)
            if not chunk_tokens:
                continue

            overlap = query_tokens.intersection(chunk_tokens)
            if not overlap:
                continue

            tf = sum(chunk_tokens.count(tok) for tok in overlap)
            score = tf / (math.sqrt(len(chunk_tokens)) + 1.0)
            scored_chunks.append((score, chunk))

        scored_chunks.sort(key=lambda x: x[0], reverse=True)
        top_results = scored_chunks[:top_k]

        if not top_results:
            return {"answer": "No matching knowledge chunks found.", "chunks": []}

        result_chunks: list[dict[str, Any]] = []
        answer_parts: list[str] = []

        for score, chunk in top_results:
            c_dict = asdict(chunk)
            c_dict["similarity_score"] = round(score, 4)
            c_dict["snippet"] = chunk.text[:200] + ("..." if len(chunk.text) > 200 else "")
            result_chunks.append(c_dict)
            answer_parts.append(f"[{chunk.section} ({chunk.source_title})]: {chunk.text}")

        answer = "\n\n".join(answer_parts)
        return {
            "answer": answer,
            "chunks": result_chunks,
        }
