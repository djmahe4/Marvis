# marvis/quantum/reasoning_store.py
"""Disk persistence for reasoning sessions (main.py's `reasoning_sessions`
dict) and QuantumMemory's timeline. Placed under marvis/quantum/ (not
marvis/knowledge/) since it imports the reasoning dataclasses and owns all
dataclass <-> JSON conversion, so marvis/quantum/reasoning.py itself never
needs to import sqlite3.
"""
import json
import sqlite3
from dataclasses import asdict
from datetime import datetime
from typing import Any

from marvis.quantum.reasoning import BranchState, ReasoningSnapshot


def _branches_to_json(branches: list[BranchState]) -> str:
    return json.dumps([asdict(b) for b in branches])


def _branches_from_json(raw: str) -> list[BranchState]:
    return [BranchState(**b) for b in json.loads(raw)]


class ReasoningStore:
    """Persists main.py's ad-hoc reasoning_sessions dict and QuantumMemory's
    append-only snapshot timeline."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS reasoning_sessions (
                    session_id TEXT PRIMARY KEY,
                    step INTEGER NOT NULL,
                    branches TEXT NOT NULL,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS reasoning_timeline (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    step INTEGER NOT NULL,
                    branches TEXT NOT NULL,
                    entangled_state TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
            """)
            conn.commit()
        finally:
            conn.close()

    # --- reasoning_sessions (main.py's dict of {session_id: {step, branches}}) ---

    def save_session(self, session_id: str, step: int, branches: list[BranchState]) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO reasoning_sessions (session_id, step, branches)
                   VALUES (?, ?, ?)
                   ON CONFLICT(session_id) DO UPDATE SET
                       step=excluded.step,
                       branches=excluded.branches,
                       updated_at=CURRENT_TIMESTAMP""",
                (session_id, step, _branches_to_json(branches)),
            )
            conn.commit()
        finally:
            conn.close()

    def load_sessions(self) -> dict[str, dict[str, Any]]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute("SELECT * FROM reasoning_sessions").fetchall()
            return {
                row["session_id"]: {
                    "step": row["step"],
                    "branches": _branches_from_json(row["branches"]),
                }
                for row in rows
            }
        finally:
            conn.close()

    def delete_session(self, session_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM reasoning_sessions WHERE session_id = ?", (session_id,))
            conn.commit()
        finally:
            conn.close()

    # --- reasoning_timeline (QuantumMemory._timeline) ---

    def append_snapshot(self, snapshot: ReasoningSnapshot) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO reasoning_timeline (step, branches, entangled_state, created_at)
                   VALUES (?, ?, ?, ?)""",
                (
                    snapshot.step,
                    _branches_to_json(snapshot.branches),
                    json.dumps(snapshot.entangled_state),
                    snapshot.created_at.isoformat(),
                ),
            )
            conn.commit()
        finally:
            conn.close()

    def load_timeline(self) -> list[ReasoningSnapshot]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM reasoning_timeline ORDER BY seq ASC"
            ).fetchall()
            return [
                ReasoningSnapshot(
                    step=row["step"],
                    branches=_branches_from_json(row["branches"]),
                    entangled_state=json.loads(row["entangled_state"]),
                    created_at=datetime.fromisoformat(row["created_at"]),
                )
                for row in rows
            ]
        finally:
            conn.close()

    def truncate_after_step(self, step: int) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            row = conn.execute(
                "SELECT seq FROM reasoning_timeline WHERE step = ? ORDER BY seq ASC LIMIT 1",
                (step,),
            ).fetchone()
            if row is not None:
                conn.execute("DELETE FROM reasoning_timeline WHERE seq > ?", (row[0],))
                conn.commit()
        finally:
            conn.close()

    def clear(self) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM reasoning_sessions")
            conn.execute("DELETE FROM reasoning_timeline")
            conn.commit()
        finally:
            conn.close()
