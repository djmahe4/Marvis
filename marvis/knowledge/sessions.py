# marvis/knowledge/sessions.py
"""Disk persistence for resumable research sessions and their cluster board.

A research session captures everything the Research tab's step-through
pipeline accumulates (curated-pipeline step results, the custom aggregate
result, scrape results, an on-command analyze result, and the applied
reasoning config) so a browser reload or backend restart doesn't discard
in-progress work. Clusters let sources be manually grouped, independent of
the automatic cross-list domain correlation.
"""
import json
import sqlite3
from uuid import uuid4


class ResearchSessionStore:
    """Persists named, resumable research sessions."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_sessions (
                    session_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    reasoning_config TEXT,
                    custom_result TEXT,
                    scrape_results TEXT,
                    analyze_result TEXT,
                    filter_domain TEXT,
                    persist_flag INTEGER DEFAULT 1,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_session_steps (
                    session_id TEXT NOT NULL,
                    source_label TEXT NOT NULL,
                    step_index INTEGER NOT NULL,
                    result TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (session_id, source_label)
                )
            """)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_steps_session "
                "ON research_session_steps(session_id, step_index)"
            )
            # load_session() joins against the cluster tables, so this store
            # also ensures they exist -- IF NOT EXISTS makes this idempotent
            # regardless of whether a ClusterStore has run against the same
            # db file yet.
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_clusters (
                    cluster_id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    color TEXT,
                    position INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_cluster_members (
                    cluster_id TEXT NOT NULL,
                    item_value TEXT NOT NULL,
                    item_kind TEXT NOT NULL DEFAULT 'url',
                    note TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (cluster_id, item_value)
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_chat_turns (
                    turn_id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    meta TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_chat_session "
                "ON research_chat_turns(session_id, created_at)"
            )
            conn.commit()
        finally:
            conn.close()

    def append_turn(self, session_id: str, role: str, content: str, meta: dict | None = None) -> dict:
        turn_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO research_chat_turns (turn_id, session_id, role, content, meta)
                   VALUES (?, ?, ?, ?, ?)""",
                (turn_id, session_id, role, content, json.dumps(meta) if meta else None),
            )
            conn.execute(
                "UPDATE research_sessions SET updated_at = CURRENT_TIMESTAMP WHERE session_id = ?",
                (session_id,),
            )
            conn.commit()
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT * FROM research_chat_turns WHERE turn_id = ?", (turn_id,)
            ).fetchone()
            return self._turn_row_to_dict(row)
        finally:
            conn.close()

    def list_turns(self, session_id: str, limit: int | None = None) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = (
                "SELECT * FROM research_chat_turns WHERE session_id = ? "
                "ORDER BY created_at ASC"
            )
            rows = conn.execute(query, (session_id,)).fetchall()
            turns = [self._turn_row_to_dict(row) for row in rows]
            if limit is not None and limit > 0:
                return turns[-limit:]
            return turns
        finally:
            conn.close()

    @staticmethod
    def _turn_row_to_dict(row) -> dict:
        return {
            "turn_id": row["turn_id"],
            "session_id": row["session_id"],
            "role": row["role"],
            "content": row["content"],
            "meta": json.loads(row["meta"]) if row["meta"] else None,
            "created_at": row["created_at"],
        }

    def create_session(self, name: str, reasoning_config: dict | None = None) -> dict:
        session_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO research_sessions (session_id, name, reasoning_config)
                   VALUES (?, ?, ?)""",
                (session_id, name, json.dumps(reasoning_config) if reasoning_config else None),
            )
            conn.commit()
        finally:
            conn.close()
        return self.load_session(session_id)

    def list_sessions(self) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """SELECT s.session_id, s.name, s.created_at, s.updated_at,
                          (SELECT COUNT(*) FROM research_session_steps st WHERE st.session_id = s.session_id) AS step_count,
                          (SELECT COUNT(*) FROM research_clusters c WHERE c.session_id = s.session_id) AS cluster_count
                   FROM research_sessions s
                   ORDER BY s.updated_at DESC"""
            ).fetchall()
            return [dict(row) for row in rows]
        finally:
            conn.close()

    def load_session(self, session_id: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT * FROM research_sessions WHERE session_id = ?", (session_id,)
            ).fetchone()
            if row is None:
                return None

            steps = conn.execute(
                """SELECT source_label, result FROM research_session_steps
                   WHERE session_id = ? ORDER BY step_index ASC""",
                (session_id,),
            ).fetchall()
            step_order = [s["source_label"] for s in steps]
            step_results = {s["source_label"]: json.loads(s["result"]) for s in steps}

            clusters = conn.execute(
                """SELECT cluster_id, name, color, position FROM research_clusters
                   WHERE session_id = ? ORDER BY position ASC""",
                (session_id,),
            ).fetchall()
            cluster_list = []
            for cluster in clusters:
                members = conn.execute(
                    """SELECT item_value, item_kind, note FROM research_cluster_members
                       WHERE cluster_id = ?""",
                    (cluster["cluster_id"],),
                ).fetchall()
                cluster_list.append({
                    "cluster_id": cluster["cluster_id"],
                    "name": cluster["name"],
                    "color": cluster["color"],
                    "position": cluster["position"],
                    "members": [dict(m) for m in members],
                })

            return {
                "session_id": row["session_id"],
                "name": row["name"],
                "reasoning_config": json.loads(row["reasoning_config"]) if row["reasoning_config"] else None,
                "custom_result": json.loads(row["custom_result"]) if row["custom_result"] else None,
                "scrape_results": json.loads(row["scrape_results"]) if row["scrape_results"] else {},
                "analyze_result": json.loads(row["analyze_result"]) if row["analyze_result"] else None,
                "filter_domain": row["filter_domain"],
                "persist_flag": bool(row["persist_flag"]),
                "step_order": step_order,
                "step_results": step_results,
                "clusters": cluster_list,
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
            }
        finally:
            conn.close()

    def save_step(self, session_id: str, source_label: str, step_index: int, result: dict) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO research_session_steps (session_id, source_label, step_index, result)
                   VALUES (?, ?, ?, ?)
                   ON CONFLICT(session_id, source_label) DO UPDATE SET
                       step_index=excluded.step_index,
                       result=excluded.result""",
                (session_id, source_label, step_index, json.dumps(result)),
            )
            conn.execute(
                "UPDATE research_sessions SET updated_at = CURRENT_TIMESTAMP WHERE session_id = ?",
                (session_id,),
            )
            conn.commit()
        finally:
            conn.close()

    def delete_step(self, session_id: str, source_label: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "DELETE FROM research_session_steps WHERE session_id = ? AND source_label = ?",
                (session_id, source_label),
            )
            conn.commit()
        finally:
            conn.close()

    def update_session(self, session_id: str, **fields) -> dict | None:
        """Partial update — only columns present in `fields` are written."""
        allowed = {
            "name", "reasoning_config", "custom_result", "scrape_results",
            "analyze_result", "filter_domain", "persist_flag",
        }
        json_fields = {"reasoning_config", "custom_result", "scrape_results", "analyze_result"}
        updates = {k: v for k, v in fields.items() if k in allowed}
        if not updates:
            return self.load_session(session_id)

        set_clauses = []
        values = []
        for key, value in updates.items():
            set_clauses.append(f"{key} = ?")
            if key in json_fields:
                values.append(json.dumps(value) if value is not None else None)
            elif key == "persist_flag":
                values.append(1 if value else 0)
            else:
                values.append(value)
        set_clauses.append("updated_at = CURRENT_TIMESTAMP")
        values.append(session_id)

        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                f"UPDATE research_sessions SET {', '.join(set_clauses)} WHERE session_id = ?",
                values,
            )
            conn.commit()
        finally:
            conn.close()
        return self.load_session(session_id)

    def touch(self, session_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "UPDATE research_sessions SET updated_at = CURRENT_TIMESTAMP WHERE session_id = ?",
                (session_id,),
            )
            conn.commit()
        finally:
            conn.close()

    def delete_session(self, session_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            cluster_ids = [
                row[0] for row in conn.execute(
                    "SELECT cluster_id FROM research_clusters WHERE session_id = ?", (session_id,)
                ).fetchall()
            ]
            for cluster_id in cluster_ids:
                conn.execute("DELETE FROM research_cluster_members WHERE cluster_id = ?", (cluster_id,))
            conn.execute("DELETE FROM research_clusters WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM research_session_steps WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM research_chat_turns WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM research_sessions WHERE session_id = ?", (session_id,))
            conn.commit()
        finally:
            conn.close()


class ClusterStore:
    """Persists user-created clusters for manually grouping research sources."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_clusters (
                    cluster_id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    color TEXT,
                    position INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_clusters_session "
                "ON research_clusters(session_id, position)"
            )
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_cluster_members (
                    cluster_id TEXT NOT NULL,
                    item_value TEXT NOT NULL,
                    item_kind TEXT NOT NULL DEFAULT 'url',
                    note TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (cluster_id, item_value)
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def _load_cluster(self, conn: sqlite3.Connection, cluster_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT cluster_id, session_id, name, color, position FROM research_clusters WHERE cluster_id = ?",
            (cluster_id,),
        ).fetchone()
        if row is None:
            return None
        members = conn.execute(
            "SELECT item_value, item_kind, note FROM research_cluster_members WHERE cluster_id = ?",
            (cluster_id,),
        ).fetchall()
        return {
            "cluster_id": row["cluster_id"],
            "session_id": row["session_id"],
            "name": row["name"],
            "color": row["color"],
            "position": row["position"],
            "members": [dict(m) for m in members],
        }

    def _session_exists(self, conn: sqlite3.Connection, session_id: str) -> bool:
        row = conn.execute(
            "SELECT 1 FROM research_sessions WHERE session_id = ?", (session_id,)
        ).fetchone()
        return row is not None

    def _cluster_exists(self, conn: sqlite3.Connection, cluster_id: str) -> bool:
        row = conn.execute(
            "SELECT 1 FROM research_clusters WHERE cluster_id = ?", (cluster_id,)
        ).fetchone()
        return row is not None

    def create_cluster(self, session_id: str, name: str, color: str | None = None, position: int = 0) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            if not self._session_exists(conn, session_id):
                return None
            cluster_id = str(uuid4())
            conn.execute(
                """INSERT INTO research_clusters (cluster_id, session_id, name, color, position)
                   VALUES (?, ?, ?, ?, ?)""",
                (cluster_id, session_id, name, color, position),
            )
            conn.commit()
            return self._load_cluster(conn, cluster_id)
        finally:
            conn.close()

    def list_clusters(self, session_id: str) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT cluster_id FROM research_clusters WHERE session_id = ? ORDER BY position ASC",
                (session_id,),
            ).fetchall()
            return [self._load_cluster(conn, row["cluster_id"]) for row in rows]
        finally:
            conn.close()

    def rename_cluster(self, cluster_id: str, name: str | None = None, color: str | None = None, position: int | None = None) -> dict | None:
        set_clauses = []
        values = []
        if name is not None:
            set_clauses.append("name = ?")
            values.append(name)
        if color is not None:
            set_clauses.append("color = ?")
            values.append(color)
        if position is not None:
            set_clauses.append("position = ?")
            values.append(position)
        if not set_clauses:
            conn = sqlite3.connect(self.db_path)
            try:
                return self._load_cluster(conn, cluster_id)
            finally:
                conn.close()

        values.append(cluster_id)
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                f"UPDATE research_clusters SET {', '.join(set_clauses)} WHERE cluster_id = ?",
                values,
            )
            conn.commit()
            return self._load_cluster(conn, cluster_id)
        finally:
            conn.close()

    def delete_cluster(self, cluster_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM research_cluster_members WHERE cluster_id = ?", (cluster_id,))
            conn.execute("DELETE FROM research_clusters WHERE cluster_id = ?", (cluster_id,))
            conn.commit()
        finally:
            conn.close()

    def add_member(self, cluster_id: str, item_value: str, item_kind: str = "url", note: str | None = None) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            if not self._cluster_exists(conn, cluster_id):
                return None
            conn.execute(
                """INSERT INTO research_cluster_members (cluster_id, item_value, item_kind, note)
                   VALUES (?, ?, ?, ?)
                   ON CONFLICT(cluster_id, item_value) DO UPDATE SET
                       item_kind=excluded.item_kind,
                       note=excluded.note""",
                (cluster_id, item_value, item_kind, note),
            )
            conn.commit()
            return self._load_cluster(conn, cluster_id)
        finally:
            conn.close()

    def remove_member(self, cluster_id: str, item_value: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "DELETE FROM research_cluster_members WHERE cluster_id = ? AND item_value = ?",
                (cluster_id, item_value),
            )
            conn.commit()
            return self._load_cluster(conn, cluster_id)
        finally:
            conn.close()

    def move_member(self, from_cluster_id: str, to_cluster_id: str, item_value: str, item_kind: str = "url") -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            if not self._cluster_exists(conn, to_cluster_id):
                return None
            conn.execute(
                "DELETE FROM research_cluster_members WHERE cluster_id = ? AND item_value = ?",
                (from_cluster_id, item_value),
            )
            conn.execute(
                """INSERT INTO research_cluster_members (cluster_id, item_value, item_kind)
                   VALUES (?, ?, ?)
                   ON CONFLICT(cluster_id, item_value) DO UPDATE SET item_kind=excluded.item_kind""",
                (to_cluster_id, item_value, item_kind),
            )
            conn.commit()
            return self._load_cluster(conn, to_cluster_id)
        finally:
            conn.close()
