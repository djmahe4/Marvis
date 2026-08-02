"""Folder-aware Wiki Vault with YAML frontmatter parsing and [[wikilink]] indexing."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

try:
    import yaml
except ImportError:
    yaml = None  # type: ignore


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
    def __init__(self) -> None:
        self.documents: dict[str, WikiDocument] = {}
        self.folders: set[str] = {"/"}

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

    def save_document(self, folder: str, title: str, content: str) -> WikiDocument:
        normalized_folder = folder.strip("/") or "/"
        normalized_title = title.strip("/")
        doc_id = (
            f"{normalized_folder}/{normalized_title}".strip("/")
            if normalized_folder != "/"
            else normalized_title
        )
        doc = self._parse_document(doc_id, normalized_folder, normalized_title, content)
        self.documents[doc_id] = doc
        self.folders.add(normalized_folder)
        return doc

    def list_tree(self) -> dict[str, Any]:
        """Return a nested folder tree structure with documents."""
        return {
            "documents": [doc.__dict__ for doc in self.documents.values()],
            "folders": sorted(list(self.folders)),
        }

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
