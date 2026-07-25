# marvis/agents/task_store.py
"""Disk persistence for TaskOrchestrator's task queue and entangled memory.

Deliberately has no table for `_running` — that set is derivable as
`{t for t in tasks if t.status is RUNNING}`, and after a crash it must be
empty anyway (see mark_orphaned_running). A separate table would be a
second source of truth that can disagree with the tasks table.
"""
import json
import sqlite3
from dataclasses import asdict
from typing import Any

from marvis.agents.orchestration import AgentTask, TaskStatus


class TaskStore:
    """Persists AgentTask rows and the orchestrator's shared entangled beliefs."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS agent_tasks (
                    task_id TEXT PRIMARY KEY,
                    capability TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    status TEXT NOT NULL,
                    assigned_agent TEXT,
                    result TEXT,
                    queue_index INTEGER,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS entangled_beliefs (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def upsert_task(self, task: AgentTask, queue_index: int | None = None) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO agent_tasks
                       (task_id, capability, payload, status, assigned_agent, result, queue_index)
                   VALUES (?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(task_id) DO UPDATE SET
                       capability=excluded.capability,
                       payload=excluded.payload,
                       status=excluded.status,
                       assigned_agent=excluded.assigned_agent,
                       result=excluded.result,
                       queue_index=excluded.queue_index,
                       updated_at=CURRENT_TIMESTAMP""",
                (
                    task.task_id,
                    task.capability,
                    json.dumps(task.payload),
                    str(task.status),
                    task.assigned_agent,
                    json.dumps(task.result) if task.result is not None else None,
                    queue_index,
                ),
            )
            conn.commit()
        finally:
            conn.close()

    def set_status(self, task_id: str, status: TaskStatus) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "UPDATE agent_tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE task_id = ?",
                (str(status), task_id),
            )
            conn.commit()
        finally:
            conn.close()

    def load_tasks(self) -> list[dict[str, Any]]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT * FROM agent_tasks ORDER BY queue_index ASC, created_at ASC"
            ).fetchall()
            return [
                {
                    "task_id": row["task_id"],
                    "capability": row["capability"],
                    "payload": json.loads(row["payload"]),
                    "status": row["status"],
                    "assigned_agent": row["assigned_agent"],
                    "result": json.loads(row["result"]) if row["result"] else None,
                    "queue_index": row["queue_index"],
                }
                for row in rows
            ]
        finally:
            conn.close()

    def mark_orphaned_running(self) -> list[str]:
        """Boot-time cleanup: any task persisted as RUNNING died with the
        previous process (the asyncio task executing it no longer exists).
        Flip them to a terminal INTERRUPTED status rather than leaving them
        RUNNING (which would permanently consume orchestrator concurrency
        slots) or auto-requeuing them (which could re-fire non-idempotent,
        rate-limited LLM calls). Returns the affected task ids."""
        conn = sqlite3.connect(self.db_path)
        try:
            rows = conn.execute(
                "SELECT task_id FROM agent_tasks WHERE status = ?", (str(TaskStatus.RUNNING),)
            ).fetchall()
            task_ids = [row[0] for row in rows]
            if task_ids:
                conn.executemany(
                    "UPDATE agent_tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE task_id = ?",
                    [("interrupted", task_id) for task_id in task_ids],
                )
                conn.commit()
            return task_ids
        finally:
            conn.close()

    def save_belief(self, key: str, value: Any) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO entangled_beliefs (key, value) VALUES (?, ?)
                   ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP""",
                (key, json.dumps(value)),
            )
            conn.commit()
        finally:
            conn.close()

    def load_beliefs(self) -> dict[str, Any]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute("SELECT key, value FROM entangled_beliefs").fetchall()
            return {row["key"]: json.loads(row["value"]) for row in rows}
        finally:
            conn.close()

    def clear(self) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM agent_tasks")
            conn.execute("DELETE FROM entangled_beliefs")
            conn.commit()
        finally:
            conn.close()
