"""Folder-aware Wiki Vault with YAML frontmatter parsing and [[wikilink]] indexing.

Backed by markdown files on disk when `vault_dir` is set (durable across
restarts); falls back to the original purely in-memory behaviour when it
isn't, e.g. when persistence is globally disabled via MARVIS_PERSIST=0."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import yaml
except ImportError:
    yaml = None  # type: ignore

from marvis.knowledge.grover import grover_amplify

# Characters illegal in filenames on Windows (and awkward elsewhere), plus
# path-traversal guarding -- vault_dir is the only sandbox, folder/title
# come from user input over the API.
_UNSAFE_PATH_CHARS = re.compile(r'[<>:"|?*\x00-\x1f]')


def _sanitize_path_segment(segment: str) -> str:
    segment = segment.strip().strip("/\\")
    segment = _UNSAFE_PATH_CHARS.sub("_", segment)
    segment = segment.replace("..", "_")
    return segment or "_"


@dataclass
class WikiDocument:
    id: str
    folder: str  # e.g., "Research/Security" or "/"
    title: str
    content: str  # Full raw markdown with YAML frontmatter
    body: str  # Content without frontmatter
    frontmatter: dict[str, Any] = field(default_factory=dict)
    headings: list[str] = field(default_factory=list)
    wikilinks: list[str] = field(default_factory=list)
    updated_at: str = ""


class WikiVaultStore:
    def __init__(self, vault_dir: Path | str | None = None) -> None:
        self.documents: dict[str, WikiDocument] = {}
        self.folders: set[str] = {"/"}
        self.vault_dir = Path(vault_dir) if vault_dir else None

    # -- YAML -----------------------------------------------------------

    def _parse_yaml_fallback(self, raw_yaml: str) -> dict[str, Any]:
        """Simple fallback parser for YAML frontmatter if PyYAML is unavailable."""
        res: dict[str, Any] = {}
        for line in raw_yaml.splitlines():
            line = line.strip()
            if not line or line.startswith("#") or ":" not in line:
                continue
            k, v = line.split(":", 1)
            k = k.strip()
            v = v.strip()
            if v.startswith("[") and v.endswith("]"):
                items = [item.strip(" '\"") for item in v[1:-1].split(",") if item.strip()]
                res[k] = items
            else:
                res[k] = v.strip("'\"")
        return res

    def _dump_frontmatter(self, frontmatter: dict[str, Any]) -> str:
        if yaml is not None:
            return yaml.safe_dump(frontmatter, sort_keys=False).strip()
        lines = []
        for k, v in frontmatter.items():
            if isinstance(v, list):
                lines.append(f"{k}: [{', '.join(str(x) for x in v)}]")
            else:
                lines.append(f"{k}: {v}")
        return "\n".join(lines)

    def compose_content(self, body: str, frontmatter: dict[str, Any]) -> str:
        """Compose raw document markdown with serialized YAML frontmatter."""
        fm_text = self._dump_frontmatter(frontmatter)
        return f"---\n{fm_text}\n---\n\n{body.lstrip()}"

    def _parse_document(self, doc_id: str, folder: str, title: str, raw_content: str) -> WikiDocument:
        frontmatter: dict[str, Any] = {}
        body = raw_content

        # Extract YAML frontmatter if delimited by ---
        if raw_content.startswith("---"):
            parts = raw_content.split("---", 2)
            if len(parts) >= 3:
                yaml_text = parts[1]
                body = parts[2].lstrip()
                if yaml is not None:
                    try:
                        loaded = yaml.safe_load(yaml_text)
                        if isinstance(loaded, dict):
                            frontmatter = loaded
                    except Exception:
                        frontmatter = self._parse_yaml_fallback(yaml_text)
                else:
                    frontmatter = self._parse_yaml_fallback(yaml_text)

        # Extract # headings
        headings = [
            line.lstrip("#").strip()
            for line in body.splitlines()
            if line.strip().startswith("#")
        ]

        # Extract [[wikilinks]]
        wikilinks = re.findall(r"\[\[(.*?)\]\]", body)

        return WikiDocument(
            id=doc_id,
            folder=folder or "/",
            title=title,
            content=raw_content,
            body=body,
            frontmatter=frontmatter,
            headings=headings,
            wikilinks=wikilinks,
        )

    # -- Disk -------------------------------------------------------------

    def _disk_path(self, folder: str, title: str) -> Path | None:
        if self.vault_dir is None:
            return None
        safe_folder = "/".join(_sanitize_path_segment(p) for p in folder.split("/") if p and p != "/")
        safe_title = _sanitize_path_segment(title)
        base = self.vault_dir / safe_folder if safe_folder else self.vault_dir
        return base / f"{safe_title}.md"

    def load_from_disk(self) -> None:
        """Restore documents from markdown files under vault_dir. Populates
        self.documents/self.folders directly (not via save_document, which
        would immediately re-write every file just read back)."""
        if self.vault_dir is None or not self.vault_dir.exists():
            return
        for path in sorted(self.vault_dir.rglob("*.md")):
            rel = path.relative_to(self.vault_dir)
            title = path.stem
            folder = "/".join(rel.parts[:-1]) or "/"
            doc_id = f"{folder}/{title}".strip("/") if folder != "/" else title
            try:
                raw_content = path.read_text(encoding="utf-8")
            except OSError:
                continue
            doc = self._parse_document(doc_id, folder, title, raw_content)
            try:
                doc.updated_at = datetime.fromtimestamp(
                    path.stat().st_mtime, tz=timezone.utc
                ).isoformat()
            except OSError:
                pass
            self.documents[doc_id] = doc
            self.folders.add(folder)

    # -- CRUD ---------------------------------------------------------------

    def compose_content(self, content: str, extra_frontmatter: dict[str, Any]) -> str:
        """Merge `extra_frontmatter` (tags/sources/session_id/chaos/...) into
        `content`'s frontmatter block, creating one if content has none.
        Only non-empty values are merged in, so callers can pass a dict with
        unset optional fields without clobbering anything already there."""
        extra = {k: v for k, v in extra_frontmatter.items() if v not in (None, [], {}, "")}
        if not extra:
            return content

        existing_frontmatter: dict[str, Any] = {}
        body = content
        if content.startswith("---"):
            parts = content.split("---", 2)
            if len(parts) >= 3:
                yaml_text = parts[1]
                body = parts[2].lstrip()
                if yaml is not None:
                    try:
                        loaded = yaml.safe_load(yaml_text)
                        if isinstance(loaded, dict):
                            existing_frontmatter = loaded
                    except Exception:
                        existing_frontmatter = self._parse_yaml_fallback(yaml_text)
                else:
                    existing_frontmatter = self._parse_yaml_fallback(yaml_text)

        merged = {**existing_frontmatter, **extra}
        return f"---\n{self._dump_frontmatter(merged)}\n---\n\n{body}"

    def save_document(self, folder: str, title: str, content: str) -> WikiDocument:
        normalized_folder = folder.strip("/") or "/"
        normalized_title = title.strip("/")
        doc_id = (
            f"{normalized_folder}/{normalized_title}".strip("/")
            if normalized_folder != "/"
            else normalized_title
        )
        doc = self._parse_document(doc_id, normalized_folder, normalized_title, content)
        doc.updated_at = datetime.now(timezone.utc).isoformat()
        self.documents[doc_id] = doc
        self.folders.add(normalized_folder)

        disk_path = self._disk_path(normalized_folder, normalized_title)
        if disk_path is not None:
            disk_path.parent.mkdir(parents=True, exist_ok=True)
            disk_path.write_text(doc.content, encoding="utf-8")

        return doc

    def delete_document(self, doc_id: str) -> bool:
        doc = self.documents.pop(doc_id, None)
        if doc is None:
            return False
        disk_path = self._disk_path(doc.folder, doc.title)
        if disk_path is not None and disk_path.exists():
            try:
                disk_path.unlink()
            except OSError:
                pass
        return True

    def list_tree(self) -> dict[str, Any]:
        """Return a nested folder tree structure with documents."""
        return {
            "documents": [doc.__dict__ for doc in self.documents.values()],
            "folders": sorted(list(self.folders)),
        }

    def list_tags(self) -> list[str]:
        tags: set[str] = set()
        for doc in self.documents.values():
            raw = doc.frontmatter.get("tags")
            if isinstance(raw, list):
                tags.update(str(t) for t in raw)
            elif isinstance(raw, str) and raw:
                tags.add(raw)
        return sorted(tags)

    def search(
        self,
        query: str = "",
        tags: list[str] | None = None,
        since: str | None = None,
    ) -> list[dict[str, Any]]:
        matches: list[dict[str, Any]] = []
        q = query.lower().strip()
        wanted_tags = set(tags or [])
        for doc in self.documents.values():
            if wanted_tags:
                doc_tags = doc.frontmatter.get("tags") or []
                if isinstance(doc_tags, str):
                    doc_tags = [doc_tags]
                if not wanted_tags.intersection(doc_tags):
                    continue
            if since and doc.updated_at and doc.updated_at < since:
                continue

            score = 0.0
            if not q:
                score = 1.0
            elif q in doc.title.lower():
                score = 1.0
            elif q in doc.body.lower():
                score = 0.5
            if score <= 0.0:
                continue
            item = dict(doc.__dict__)
            item["score"] = score
            matches.append(item)

        if not matches:
            return []
        amplified = grover_amplify(matches, iterations=1) if q else matches
        return sorted(amplified, key=lambda x: x["score"], reverse=True)

    def get_mentions(self, query: str = "") -> list[dict[str, str]]:
        """Return completion items for @ mentions: folders, documents, and headings."""
        q = query.lower().lstrip("@")
        results = []

        # Folders
        for folder in sorted(list(self.folders)):
            if q in folder.lower():
                results.append({"type": "folder", "label": f"@{folder}", "value": folder})

        # Documents & Headings
        for doc in self.documents.values():
            folder_part = f"{doc.folder}/" if doc.folder and doc.folder != "/" else ""
            doc_label = f"@{folder_part}{doc.title}"
            if q in doc_label.lower() or q in doc.title.lower():
                results.append({"type": "document", "label": doc_label, "value": doc_label})

            for h in doc.headings:
                h_label = f"{doc_label}#{h}"
                if q in h_label.lower() or q in h.lower():
                    results.append({"type": "heading", "label": h_label, "value": h_label})

        return results[:15]
