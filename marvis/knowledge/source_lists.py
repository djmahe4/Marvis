# marvis/knowledge/source_lists.py
"""Disk persistence for user-owned research source lists. Seeds a *copy* of
`DEFAULT_SOURCE_LISTS` (marvis/knowledge/research.py) so the module constant
itself stays untouched and `run_default_pipeline()` keeps working unchanged;
forking a seed list here never mutates the pristine seed row.
"""
import sqlite3
from uuid import uuid4


class SourceListStore:
    """Persists source lists and their URL entries."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS source_lists (
                    list_id TEXT PRIMARY KEY,
                    label TEXT NOT NULL UNIQUE,
                    description TEXT,
                    is_seed INTEGER DEFAULT 0,
                    position INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS source_list_entries (
                    list_id TEXT NOT NULL,
                    url TEXT NOT NULL,
                    note TEXT,
                    position INTEGER DEFAULT 0,
                    enabled INTEGER DEFAULT 1,
                    PRIMARY KEY (list_id, url)
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def _load_list(self, conn: sqlite3.Connection, list_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM source_lists WHERE list_id = ?", (list_id,)
        ).fetchone()
        if row is None:
            return None
        entries = conn.execute(
            """SELECT url, note, position, enabled FROM source_list_entries
               WHERE list_id = ? ORDER BY position ASC""",
            (list_id,),
        ).fetchall()
        return {
            "list_id": row["list_id"],
            "label": row["label"],
            "description": row["description"],
            "is_seed": bool(row["is_seed"]),
            "position": row["position"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "entries": [
                {
                    "url": e["url"],
                    "note": e["note"],
                    "position": e["position"],
                    "enabled": bool(e["enabled"]),
                }
                for e in entries
            ],
            "urls": [e["url"] for e in entries if e["enabled"]],
        }

    def seed_defaults(self, defaults: dict[str, list[str]]) -> int:
        """INSERT OR IGNORE by label, is_seed=1. Idempotent across two runs."""
        conn = sqlite3.connect(self.db_path)
        inserted = 0
        try:
            for position, (label, urls) in enumerate(defaults.items()):
                cur = conn.execute(
                    """INSERT OR IGNORE INTO source_lists (list_id, label, is_seed, position)
                       VALUES (?, ?, 1, ?)""",
                    (str(uuid4()), label, position),
                )
                if cur.rowcount:
                    inserted += 1
                    list_id = conn.execute(
                        "SELECT list_id FROM source_lists WHERE label = ?", (label,)
                    ).fetchone()[0]
                    for entry_position, url in enumerate(urls):
                        conn.execute(
                            """INSERT OR IGNORE INTO source_list_entries
                                   (list_id, url, position) VALUES (?, ?, ?)""",
                            (list_id, url, entry_position),
                        )
            conn.commit()
        finally:
            conn.close()
        return inserted

    def list_lists(self, include_seeds: bool = True) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = "SELECT list_id FROM source_lists"
            if not include_seeds:
                query += " WHERE is_seed = 0"
            query += " ORDER BY position ASC, created_at ASC"
            rows = conn.execute(query).fetchall()
            return [self._load_list(conn, row["list_id"]) for row in rows]
        finally:
            conn.close()

    def get_list(self, list_id: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            return self._load_list(conn, list_id)
        finally:
            conn.close()

    def get_by_label(self, label: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT list_id FROM source_lists WHERE label = ?", (label,)
            ).fetchone()
            if row is None:
                return None
            return self._load_list(conn, row["list_id"])
        finally:
            conn.close()

    def create_list(self, label: str, description: str | None = None, position: int = 0) -> dict:
        list_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO source_lists (list_id, label, description, is_seed, position)
                   VALUES (?, ?, ?, 0, ?)""",
                (list_id, label, description, position),
            )
            conn.commit()
            return self._load_list(conn, list_id)
        finally:
            conn.close()

    def update_list(self, list_id: str, **fields) -> dict | None:
        allowed = {"label", "description", "position"}
        updates = {k: v for k, v in fields.items() if k in allowed}
        conn = sqlite3.connect(self.db_path)
        try:
            if not updates:
                return self._load_list(conn, list_id)
            set_clauses = [f"{k} = ?" for k in updates]
            values = list(updates.values())
            set_clauses.append("updated_at = CURRENT_TIMESTAMP")
            values.append(list_id)
            conn.execute(
                f"UPDATE source_lists SET {', '.join(set_clauses)} WHERE list_id = ?",
                values,
            )
            conn.commit()
            return self._load_list(conn, list_id)
        finally:
            conn.close()

    def delete_list(self, list_id: str) -> None:
        """Refuses to delete a seed list -- raise ValueError instead."""
        conn = sqlite3.connect(self.db_path)
        try:
            row = conn.execute(
                "SELECT is_seed FROM source_lists WHERE list_id = ?", (list_id,)
            ).fetchone()
            if row is None:
                return
            if row[0]:
                raise ValueError("Cannot delete a seed source list; fork it instead")
            conn.execute("DELETE FROM source_list_entries WHERE list_id = ?", (list_id,))
            conn.execute("DELETE FROM source_lists WHERE list_id = ?", (list_id,))
            conn.commit()
        finally:
            conn.close()

    def fork_list(self, list_id: str, new_label: str) -> dict:
        conn = sqlite3.connect(self.db_path)
        try:
            source = self._load_list(conn, list_id)
            if source is None:
                raise ValueError(f"Unknown list_id: {list_id}")
            new_id = str(uuid4())
            conn.execute(
                """INSERT INTO source_lists (list_id, label, description, is_seed, position)
                   VALUES (?, ?, ?, 0, ?)""",
                (new_id, new_label, source["description"], source["position"]),
            )
            for entry in source["entries"]:
                conn.execute(
                    """INSERT INTO source_list_entries (list_id, url, note, position, enabled)
                       VALUES (?, ?, ?, ?, ?)""",
                    (new_id, entry["url"], entry["note"], entry["position"], 1 if entry["enabled"] else 0),
                )
            conn.commit()
            return self._load_list(conn, new_id)
        finally:
            conn.close()

    def add_entry(self, list_id: str, url: str, note: str | None = None, position: int = 0, enabled: bool = True) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO source_list_entries (list_id, url, note, position, enabled)
                   VALUES (?, ?, ?, ?, ?)
                   ON CONFLICT(list_id, url) DO UPDATE SET
                       note=excluded.note,
                       position=excluded.position,
                       enabled=excluded.enabled""",
                (list_id, url, note, position, 1 if enabled else 0),
            )
            conn.execute(
                "UPDATE source_lists SET updated_at = CURRENT_TIMESTAMP WHERE list_id = ?",
                (list_id,),
            )
            conn.commit()
            return self._load_list(conn, list_id)
        finally:
            conn.close()

    def update_entry(self, list_id: str, url: str, **fields) -> dict | None:
        allowed = {"note", "position", "enabled"}
        updates = {k: v for k, v in fields.items() if k in allowed}
        conn = sqlite3.connect(self.db_path)
        try:
            if not updates:
                return self._load_list(conn, list_id)
            set_clauses = []
            values = []
            for key, value in updates.items():
                set_clauses.append(f"{key} = ?")
                if key == "enabled":
                    values.append(1 if value else 0)
                else:
                    values.append(value)
            values.extend([list_id, url])
            conn.execute(
                f"UPDATE source_list_entries SET {', '.join(set_clauses)} "
                f"WHERE list_id = ? AND url = ?",
                values,
            )
            conn.execute(
                "UPDATE source_lists SET updated_at = CURRENT_TIMESTAMP WHERE list_id = ?",
                (list_id,),
            )
            conn.commit()
            return self._load_list(conn, list_id)
        finally:
            conn.close()

    def remove_entry(self, list_id: str, url: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "DELETE FROM source_list_entries WHERE list_id = ? AND url = ?",
                (list_id, url),
            )
            conn.execute(
                "UPDATE source_lists SET updated_at = CURRENT_TIMESTAMP WHERE list_id = ?",
                (list_id,),
            )
            conn.commit()
            return self._load_list(conn, list_id)
        finally:
            conn.close()

    def as_source_map(self, list_ids: list[str] | None = None) -> dict[str, list[str]]:
        """Returns exactly the shape BlogResearchAggregator._normalize_sources
        already accepts: {label: [urls]}."""
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            if list_ids is None:
                rows = conn.execute("SELECT list_id FROM source_lists ORDER BY position ASC").fetchall()
                ids = [row["list_id"] for row in rows]
            else:
                ids = list_ids
            result: dict[str, list[str]] = {}
            for list_id in ids:
                data = self._load_list(conn, list_id)
                if data is not None:
                    result[data["label"]] = data["urls"]
            return result
        finally:
            conn.close()
