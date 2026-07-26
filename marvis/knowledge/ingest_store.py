# marvis/knowledge/ingest_store.py
"""Disk persistence for the universal ingest surface: text pastes, URLs, and
uploaded images. Uploaded files live under DATA_DIR/uploads/<YYYY>/<MM>/ on
disk; the DB stores only a POSIX-relative path, and `absolute_path()` is the
sole place that resolves it back to a real filesystem path -- it must refuse
to resolve outside DATA_DIR so a doctored row can never escape it (path
traversal via a `file_path` like "../../etc/passwd").
"""
import mimetypes
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import json


class IngestStore:
    """Persists ingest items (text/url/image/source_list) and their files."""

    def __init__(self, db_path: str = "cve_memory.db", data_dir: Path = Path("marvis_data")):
        self.db_path = db_path
        self.data_dir = Path(data_dir).resolve()
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS ingest_items (
                    ingest_id TEXT PRIMARY KEY,
                    kind TEXT NOT NULL,
                    title TEXT,
                    body TEXT,
                    url TEXT,
                    file_path TEXT,
                    mime_type TEXT,
                    byte_size INTEGER,
                    session_id TEXT,
                    metadata TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_ingest_session ON ingest_items(session_id)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_ingest_kind ON ingest_items(kind)"
            )
            conn.commit()
        finally:
            conn.close()

    def _load_item(self, conn: sqlite3.Connection, ingest_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM ingest_items WHERE ingest_id = ?", (ingest_id,)
        ).fetchone()
        if row is None:
            return None
        return {
            "ingest_id": row["ingest_id"],
            "kind": row["kind"],
            "title": row["title"],
            "body": row["body"],
            "url": row["url"],
            "file_path": row["file_path"],
            "mime_type": row["mime_type"],
            "byte_size": row["byte_size"],
            "session_id": row["session_id"],
            "metadata": json.loads(row["metadata"]) if row["metadata"] else None,
            "created_at": row["created_at"],
        }

    def _insert(
        self,
        kind: str,
        title: str | None = None,
        body: str | None = None,
        url: str | None = None,
        file_path: str | None = None,
        mime_type: str | None = None,
        byte_size: int | None = None,
        session_id: str | None = None,
        metadata=None,
    ) -> dict:
        ingest_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO ingest_items
                       (ingest_id, kind, title, body, url, file_path, mime_type,
                        byte_size, session_id, metadata)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    ingest_id, kind, title, body, url, file_path, mime_type,
                    byte_size, session_id, json.dumps(metadata) if metadata is not None else None,
                ),
            )
            conn.commit()
            return self._load_item(conn, ingest_id)
        finally:
            conn.close()

    def save_text(self, body: str, title: str | None = None, session_id: str | None = None, metadata=None) -> dict:
        return self._insert(
            kind="text", title=title, body=body,
            byte_size=len(body.encode("utf-8")),
            session_id=session_id, metadata=metadata,
        )

    def save_url(self, url: str, title: str | None = None, session_id: str | None = None, metadata=None) -> dict:
        return self._insert(kind="url", title=title, url=url, session_id=session_id, metadata=metadata)

    def save_image(
        self,
        filename: str,
        content: bytes,
        mime_type: str,
        title: str | None = None,
        session_id: str | None = None,
        metadata=None,
    ) -> dict:
        ext = Path(filename).suffix
        if not ext:
            ext = mimetypes.guess_extension(mime_type) or ""
        now = datetime.now(timezone.utc)
        rel_dir = Path("uploads") / f"{now.year:04d}" / f"{now.month:02d}"
        abs_dir = self.data_dir / rel_dir
        abs_dir.mkdir(parents=True, exist_ok=True)
        stored_name = f"{uuid4()}{ext}"
        abs_path = abs_dir / stored_name
        abs_path.write_bytes(content)
        rel_path = (rel_dir / stored_name).as_posix()
        return self._insert(
            kind="image",
            title=title or filename,
            file_path=rel_path,
            mime_type=mime_type,
            byte_size=len(content),
            session_id=session_id,
            metadata=metadata,
        )

    def list_items(self, session_id: str | None = None, kind: str | None = None, limit: int = 100) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = "SELECT ingest_id FROM ingest_items"
            clauses = []
            values = []
            if session_id is not None:
                clauses.append("session_id = ?")
                values.append(session_id)
            if kind is not None:
                clauses.append("kind = ?")
                values.append(kind)
            if clauses:
                query += " WHERE " + " AND ".join(clauses)
            query += " ORDER BY created_at DESC LIMIT ?"
            values.append(limit)
            rows = conn.execute(query, values).fetchall()
            return [self._load_item(conn, row["ingest_id"]) for row in rows]
        finally:
            conn.close()

    def get_item(self, ingest_id: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            return self._load_item(conn, ingest_id)
        finally:
            conn.close()

    def delete_item(self, ingest_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            item = self._load_item(conn, ingest_id)
            if item is None:
                return
            if item["file_path"]:
                abs_path = self.absolute_path(item)
                if abs_path is not None and abs_path.exists():
                    abs_path.unlink()
            conn.execute("DELETE FROM ingest_items WHERE ingest_id = ?", (ingest_id,))
            conn.commit()
        finally:
            conn.close()

    def absolute_path(self, item: dict) -> Path | None:
        """Resolve the item's stored relative file_path against DATA_DIR,
        refusing to return anything that resolves outside it (path
        traversal safety -- a doctored DB row must not escape DATA_DIR)."""
        file_path = item.get("file_path") if isinstance(item, dict) else None
        if not file_path:
            return None
        candidate = (self.data_dir / file_path).resolve()
        try:
            candidate.relative_to(self.data_dir)
        except ValueError:
            return None
        return candidate
