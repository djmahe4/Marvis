"""Eisenhower Matrix manager with SQLite persistence."""

from datetime import datetime, timezone
from enum import Enum
import sqlite3
import uuid
from typing import Optional


class TaskQuadrant(str, Enum):
    Q1_DO_FIRST = "q1_do_first"
    Q2_SCHEDULE = "q2_schedule"
    Q3_DELEGATE = "q3_delegate"
    Q4_ELIMINATE = "q4_eliminate"


class EisenhowerManager:
    """Manages tasks prioritized into the Eisenhower Matrix."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._get_connection() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS eisenhower_tasks (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    urgent INTEGER NOT NULL,
                    important INTEGER NOT NULL,
                    quadrant TEXT NOT NULL,
                    due_date TEXT,
                    done INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    @staticmethod
    def determine_quadrant(urgent: bool, important: bool) -> TaskQuadrant:
        if urgent and important:
            return TaskQuadrant.Q1_DO_FIRST
        elif not urgent and important:
            return TaskQuadrant.Q2_SCHEDULE
        elif urgent and not important:
            return TaskQuadrant.Q3_DELEGATE
        else:
            return TaskQuadrant.Q4_ELIMINATE

    def add_task(
        self,
        title: str,
        urgent: bool,
        important: bool,
        due_date: Optional[str] = None,
    ) -> dict:
        """Add a new task categorized into its corresponding Eisenhower quadrant."""
        task_id = str(uuid.uuid4())
        quadrant = self.determine_quadrant(urgent, important)
        now_str = datetime.now(timezone.utc).isoformat()

        with self._get_connection() as conn:
            conn.execute(
                """
                INSERT INTO eisenhower_tasks (id, title, urgent, important, quadrant, due_date, done, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
                """,
                (
                    task_id,
                    title,
                    1 if urgent else 0,
                    1 if important else 0,
                    quadrant.value,
                    due_date,
                    now_str,
                    now_str,
                ),
            )
            conn.commit()

        return {
            "id": task_id,
            "title": title,
            "urgent": bool(urgent),
            "important": bool(important),
            "quadrant": quadrant.value,
            "due_date": due_date,
            "done": False,
            "created_at": now_str,
            "updated_at": now_str,
        }

    def get_matrix(self) -> dict[TaskQuadrant, list[dict]]:
        """Retrieve all active tasks grouped by Eisenhower quadrant."""
        matrix: dict[TaskQuadrant, list[dict]] = {
            TaskQuadrant.Q1_DO_FIRST: [],
            TaskQuadrant.Q2_SCHEDULE: [],
            TaskQuadrant.Q3_DELEGATE: [],
            TaskQuadrant.Q4_ELIMINATE: [],
        }

        with self._get_connection() as conn:
            cursor = conn.execute(
                "SELECT id, title, urgent, important, quadrant, due_date, done, created_at, updated_at FROM eisenhower_tasks ORDER BY created_at ASC"
            )
            rows = cursor.fetchall()

        for row in rows:
            try:
                quadrant_enum = TaskQuadrant(row["quadrant"])
            except (ValueError, TypeError):
                quadrant_enum = TaskQuadrant.Q4_ELIMINATE

            task_dict = {
                "id": row["id"],
                "title": row["title"],
                "urgent": bool(row["urgent"]),
                "important": bool(row["important"]),
                "quadrant": quadrant_enum.value,
                "due_date": row["due_date"],
                "done": bool(row["done"]),
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
            }
            matrix[quadrant_enum].append(task_dict)

        return matrix

    def toggle_task_done(self, task_id: str, done: bool = True) -> dict:
        """Mark a task as done or undone."""
        now_str = datetime.now(timezone.utc).isoformat()
        with self._get_connection() as conn:
            cursor = conn.execute(
                """
                UPDATE eisenhower_tasks
                SET done = ?, updated_at = ?
                WHERE id = ?
                """,
                (1 if done else 0, now_str, task_id),
            )
            conn.commit()
            if cursor.rowcount == 0:
                raise KeyError(f"Task with id '{task_id}' not found.")

            cursor = conn.execute(
                "SELECT id, title, urgent, important, quadrant, due_date, done, created_at, updated_at FROM eisenhower_tasks WHERE id = ?",
                (task_id,),
            )
            row = cursor.fetchone()

        return {
            "id": row["id"],
            "title": row["title"],
            "urgent": bool(row["urgent"]),
            "important": bool(row["important"]),
            "quadrant": row["quadrant"],
            "due_date": row["due_date"],
            "done": bool(row["done"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
