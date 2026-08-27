import json
import sqlite3
import uuid
from typing import Any, Dict, List, Optional


class MemoryEngine:
    """Multi-tiered memory engine supporting working, episodic, and semantic memory with SQLite persistence."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        conn = self._get_connection()
        try:
            with conn:
                conn.execute("""
                    CREATE TABLE IF NOT EXISTS working_memory (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        role TEXT NOT NULL,
                        content TEXT NOT NULL,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)
                conn.execute("""
                    CREATE TABLE IF NOT EXISTS episodic_memory (
                        event_id TEXT PRIMARY KEY,
                        event_type TEXT NOT NULL,
                        description TEXT NOT NULL,
                        tags TEXT,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)
                conn.execute("""
                    CREATE TABLE IF NOT EXISTS semantic_memory (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        subject TEXT NOT NULL,
                        fact TEXT NOT NULL,
                        tags TEXT,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)
        finally:
            conn.close()

    # Working Memory
    def add_working_turn(self, role: str, content: str) -> None:
        conn = self._get_connection()
        try:
            with conn:
                conn.execute(
                    "INSERT INTO working_memory (role, content) VALUES (?, ?)",
                    (role, content),
                )
        finally:
            conn.close()

    def get_working_memory(self) -> List[Dict[str, Any]]:
        conn = self._get_connection()
        try:
            cursor = conn.execute(
                "SELECT role, content, created_at FROM working_memory ORDER BY id ASC"
            )
            return [
                {
                    "role": row["role"],
                    "content": row["content"],
                    "created_at": row["created_at"],
                }
                for row in cursor.fetchall()
            ]
        finally:
            conn.close()

    # Episodic Memory
    def record_episodic_event(
        self, event_type: str, description: str, tags: Optional[List[str]] = None
    ) -> str:
        event_id = str(uuid.uuid4())
        tags_json = json.dumps(tags if tags is not None else [])
        conn = self._get_connection()
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO episodic_memory (event_id, event_type, description, tags)
                    VALUES (?, ?, ?, ?)
                    """,
                    (event_id, event_type, description, tags_json),
                )
        finally:
            conn.close()
        return event_id

    def list_episodic_events(self, tag: Optional[str] = None) -> List[Dict[str, Any]]:
        conn = self._get_connection()
        try:
            cursor = conn.execute(
                "SELECT event_id, event_type, description, tags, created_at FROM episodic_memory ORDER BY created_at DESC"
            )
            events = []
            for row in cursor.fetchall():
                parsed_tags = json.loads(row["tags"]) if row["tags"] else []
                if tag is not None and tag not in parsed_tags:
                    continue
                events.append({
                    "event_id": row["event_id"],
                    "event_type": row["event_type"],
                    "description": row["description"],
                    "tags": parsed_tags,
                    "created_at": row["created_at"],
                })
            return events
        finally:
            conn.close()

    # Semantic Memory
    def store_semantic_fact(
        self, subject: str, fact: str, tags: Optional[List[str]] = None
    ) -> None:
        tags_json = json.dumps(tags if tags is not None else [])
        conn = self._get_connection()
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO semantic_memory (subject, fact, tags)
                    VALUES (?, ?, ?)
                    """,
                    (subject, fact, tags_json),
                )
        finally:
            conn.close()

    def search_semantic_memory(self, query: str) -> List[Dict[str, Any]]:
        conn = self._get_connection()
        try:
            cursor = conn.execute(
                """
                SELECT id, subject, fact, tags, created_at
                FROM semantic_memory
                WHERE subject LIKE ? OR fact LIKE ? OR tags LIKE ?
                ORDER BY created_at DESC
                """,
                (f"%{query}%", f"%{query}%", f"%{query}%"),
            )
            results = []
            for row in cursor.fetchall():
                results.append({
                    "id": row["id"],
                    "subject": row["subject"],
                    "fact": row["fact"],
                    "tags": json.loads(row["tags"]) if row["tags"] else [],
                    "created_at": row["created_at"],
                })
            return results
        finally:
            conn.close()
