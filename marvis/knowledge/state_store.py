# marvis/knowledge/state_store.py
"""Disk persistence for TemporalSnapshotSystem and QuantumWiki, which are
in-memory-only today. Both stores are write-through + restore-at-boot: the
in-memory objects remain the source of truth for every read; these classes
only mirror writes to disk and hand back the rows to restore from on boot.
"""
import json
import sqlite3
from typing import Any


class TemporalStore:
    """Persists TemporalSnapshotSystem's snapshot history, ordered by a
    monotonic sequence number (not created_at, which only has 1-second
    resolution and can't distinguish snapshots taken in the same second)."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS temporal_snapshots (
                    state_id TEXT PRIMARY KEY,
                    seq INTEGER,
                    data TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def save(self, state_id: str, data: dict[str, Any]) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            next_seq = conn.execute(
                "SELECT COALESCE(MAX(seq), 0) + 1 FROM temporal_snapshots"
            ).fetchone()[0]
            conn.execute(
                "INSERT INTO temporal_snapshots (state_id, seq, data) VALUES (?, ?, ?)",
                (state_id, next_seq, json.dumps(data)),
            )
            conn.commit()
        finally:
            conn.close()

    def load_all(self) -> list[tuple[str, dict[str, Any]]]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT state_id, data FROM temporal_snapshots ORDER BY seq ASC"
            ).fetchall()
            return [(row["state_id"], json.loads(row["data"])) for row in rows]
        finally:
            conn.close()

    def truncate_after(self, state_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            row = conn.execute(
                "SELECT seq FROM temporal_snapshots WHERE state_id = ?", (state_id,)
            ).fetchone()
            if row is not None:
                conn.execute("DELETE FROM temporal_snapshots WHERE seq > ?", (row[0],))
                conn.commit()
        finally:
            conn.close()

    def clear(self) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM temporal_snapshots")
            conn.commit()
        finally:
            conn.close()


class WikiStore:
    """Persists QuantumWiki's articles keyed by title."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS wiki_articles (
                    title TEXT PRIMARY KEY,
                    content TEXT NOT NULL,
                    entangled_links TEXT,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def save_article(self, title: str, content: str, links: list[str] | None = None) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO wiki_articles (title, content, entangled_links)
                   VALUES (?, ?, ?)
                   ON CONFLICT(title) DO UPDATE SET
                       content=excluded.content,
                       entangled_links=excluded.entangled_links,
                       updated_at=CURRENT_TIMESTAMP""",
                (title, content, json.dumps(links or [])),
            )
            conn.commit()
        finally:
            conn.close()

    def load_all(self) -> dict[str, dict[str, Any]]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute("SELECT * FROM wiki_articles").fetchall()
            return {
                row["title"]: {
                    "title": row["title"],
                    "content": row["content"],
                    "entangled_links": json.loads(row["entangled_links"]) if row["entangled_links"] else [],
                }
                for row in rows
            }
        finally:
            conn.close()

    def replace_all(self, articles: dict[str, dict[str, Any]]) -> None:
        """Overwrite the whole table to match `articles` exactly — used by
        timeline rewind, which replaces the in-memory dict wholesale rather
        than going through create_article."""
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM wiki_articles")
            for article in articles.values():
                conn.execute(
                    "INSERT INTO wiki_articles (title, content, entangled_links) VALUES (?, ?, ?)",
                    (
                        article["title"],
                        article["content"],
                        json.dumps(article.get("entangled_links", [])),
                    ),
                )
            conn.commit()
        finally:
            conn.close()

    def clear(self) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM wiki_articles")
            conn.commit()
        finally:
            conn.close()
