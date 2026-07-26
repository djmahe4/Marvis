# marvis/study/store.py
"""Disk persistence for the reserved study tables: spaced-repetition review
items (Ebbinghaus/SM-2), Eisenhower-matrix priorities, and Pomodoro focus
sessions. Schema-reserved this pass -- no route consumes it for the UI yet.
"""
import json
import sqlite3
from uuid import uuid4


class StudyStore:
    """Persists review_items/review_events, priority_items, and focus_sessions."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS review_items (
                    item_id TEXT PRIMARY KEY,
                    subject_kind TEXT NOT NULL,
                    subject_ref TEXT NOT NULL,
                    title TEXT,
                    notes TEXT,
                    ease_factor REAL DEFAULT 2.5,
                    interval_days INTEGER DEFAULT 0,
                    repetitions INTEGER DEFAULT 0,
                    due_at TEXT,
                    last_grade INTEGER,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(subject_kind, subject_ref)
                )
            """)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_review_items_due ON review_items(due_at)"
            )
            conn.execute("""
                CREATE TABLE IF NOT EXISTS review_events (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    item_id TEXT NOT NULL,
                    grade INTEGER NOT NULL,
                    interval_days INTEGER NOT NULL,
                    reviewed_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS priority_items (
                    priority_id TEXT PRIMARY KEY,
                    subject_kind TEXT NOT NULL,
                    subject_ref TEXT NOT NULL,
                    urgent INTEGER DEFAULT 0,
                    important INTEGER DEFAULT 0,
                    position INTEGER DEFAULT 0,
                    done INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS focus_sessions (
                    focus_id TEXT PRIMARY KEY,
                    subject_kind TEXT,
                    subject_ref TEXT,
                    planned_minutes INTEGER NOT NULL,
                    started_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    ended_at TEXT,
                    completed INTEGER DEFAULT 0,
                    interruptions INTEGER DEFAULT 0
                )
            """)
            conn.commit()
        finally:
            conn.close()

    # --- review_items / review_events ---

    def _load_review_item(self, conn: sqlite3.Connection, item_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM review_items WHERE item_id = ?", (item_id,)
        ).fetchone()
        if row is None:
            return None
        return dict(row)

    def create_review_item(self, subject_kind: str, subject_ref: str, title: str | None = None, notes: str | None = None) -> dict:
        item_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO review_items (item_id, subject_kind, subject_ref, title, notes)
                   VALUES (?, ?, ?, ?, ?)""",
                (item_id, subject_kind, subject_ref, title, notes),
            )
            conn.commit()
            return self._load_review_item(conn, item_id)
        finally:
            conn.close()

    def list_review_items(self, subject_kind: str | None = None, due_before: str | None = None) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = "SELECT * FROM review_items"
            clauses = []
            values = []
            if subject_kind is not None:
                clauses.append("subject_kind = ?")
                values.append(subject_kind)
            if due_before is not None:
                clauses.append("due_at <= ?")
                values.append(due_before)
            if clauses:
                query += " WHERE " + " AND ".join(clauses)
            query += " ORDER BY due_at ASC"
            rows = conn.execute(query, values).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def get_review_item(self, item_id: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            return self._load_review_item(conn, item_id)
        finally:
            conn.close()

    def update_review_item(self, item_id: str, **fields) -> dict | None:
        allowed = {"title", "notes", "ease_factor", "interval_days", "repetitions", "due_at", "last_grade"}
        updates = {k: v for k, v in fields.items() if k in allowed}
        conn = sqlite3.connect(self.db_path)
        try:
            if not updates:
                return self._load_review_item(conn, item_id)
            set_clauses = [f"{k} = ?" for k in updates]
            values = list(updates.values())
            set_clauses.append("updated_at = CURRENT_TIMESTAMP")
            values.append(item_id)
            conn.execute(
                f"UPDATE review_items SET {', '.join(set_clauses)} WHERE item_id = ?",
                values,
            )
            conn.commit()
            return self._load_review_item(conn, item_id)
        finally:
            conn.close()

    def record_review_event(self, item_id: str, grade: int, interval_days: int) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO review_events (item_id, grade, interval_days)
                   VALUES (?, ?, ?)""",
                (item_id, grade, interval_days),
            )
            conn.commit()
        finally:
            conn.close()

    def list_review_events(self, item_id: str) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM review_events WHERE item_id = ? ORDER BY seq ASC", (item_id,)
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def delete_review_item(self, item_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM review_events WHERE item_id = ?", (item_id,))
            conn.execute("DELETE FROM review_items WHERE item_id = ?", (item_id,))
            conn.commit()
        finally:
            conn.close()

    # --- priority_items ---

    def create_priority(self, subject_kind: str, subject_ref: str, urgent: bool = False, important: bool = False, position: int = 0) -> dict:
        priority_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO priority_items (priority_id, subject_kind, subject_ref, urgent, important, position)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (priority_id, subject_kind, subject_ref, 1 if urgent else 0, 1 if important else 0, position),
            )
            conn.commit()
            return self._load_priority(conn, priority_id)
        finally:
            conn.close()

    def _load_priority(self, conn: sqlite3.Connection, priority_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM priority_items WHERE priority_id = ?", (priority_id,)
        ).fetchone()
        return dict(row) if row is not None else None

    def list_priorities(self, done: bool | None = None) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = "SELECT * FROM priority_items"
            values = []
            if done is not None:
                query += " WHERE done = ?"
                values.append(1 if done else 0)
            query += " ORDER BY position ASC"
            rows = conn.execute(query, values).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def update_priority(self, priority_id: str, **fields) -> dict | None:
        allowed = {"urgent", "important", "position", "done"}
        bool_fields = {"urgent", "important", "done"}
        updates = {k: v for k, v in fields.items() if k in allowed}
        conn = sqlite3.connect(self.db_path)
        try:
            if not updates:
                return self._load_priority(conn, priority_id)
            set_clauses = []
            values = []
            for key, value in updates.items():
                set_clauses.append(f"{key} = ?")
                values.append((1 if value else 0) if key in bool_fields else value)
            set_clauses.append("updated_at = CURRENT_TIMESTAMP")
            values.append(priority_id)
            conn.execute(
                f"UPDATE priority_items SET {', '.join(set_clauses)} WHERE priority_id = ?",
                values,
            )
            conn.commit()
            return self._load_priority(conn, priority_id)
        finally:
            conn.close()

    def delete_priority(self, priority_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM priority_items WHERE priority_id = ?", (priority_id,))
            conn.commit()
        finally:
            conn.close()

    # --- focus_sessions ---

    def start_focus(self, planned_minutes: int, subject_kind: str | None = None, subject_ref: str | None = None) -> dict:
        focus_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO focus_sessions (focus_id, subject_kind, subject_ref, planned_minutes)
                   VALUES (?, ?, ?, ?)""",
                (focus_id, subject_kind, subject_ref, planned_minutes),
            )
            conn.commit()
            return self._load_focus(conn, focus_id)
        finally:
            conn.close()

    def _load_focus(self, conn: sqlite3.Connection, focus_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM focus_sessions WHERE focus_id = ?", (focus_id,)
        ).fetchone()
        return dict(row) if row is not None else None

    def end_focus(self, focus_id: str, completed: bool = True, interruptions: int = 0) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """UPDATE focus_sessions SET ended_at = CURRENT_TIMESTAMP,
                       completed = ?, interruptions = ? WHERE focus_id = ?""",
                (1 if completed else 0, interruptions, focus_id),
            )
            conn.commit()
            return self._load_focus(conn, focus_id)
        finally:
            conn.close()

    def list_focus_sessions(self, subject_ref: str | None = None) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = "SELECT * FROM focus_sessions"
            values = []
            if subject_ref is not None:
                query += " WHERE subject_ref = ?"
                values.append(subject_ref)
            query += " ORDER BY started_at DESC"
            rows = conn.execute(query, values).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()
