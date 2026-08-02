# marvis/agents/persona_store.py
"""Disk persistence for personas -- agents that evolve. A persona starts from
a seed definition (the 5 hardcoded agents) or a user-created/forked copy, and
accumulates beliefs, an interaction log, and per-topic competence scores as
it is used.
"""
import json
import sqlite3
from uuid import uuid4


class PersonaStore:
    """Persists personas plus their beliefs, interaction log, and competence."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _ensure_columns(self, conn: sqlite3.Connection, table: str, columns: dict) -> None:
        """Add any missing columns to `table` in place, so a pre-existing
        on-disk db upgrades without a migration framework. `columns` maps
        column name -> full `ALTER TABLE ... ADD COLUMN` declaration
        (everything after the column name)."""
        existing = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        for name, decl in columns.items():
            if name not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {decl}")

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS personas (
                    persona_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL UNIQUE,
                    model TEXT NOT NULL,
                    system_prompt TEXT DEFAULT '',
                    capabilities TEXT DEFAULT '[]',
                    requests_per_minute INTEGER DEFAULT 15,
                    requests_per_day INTEGER DEFAULT 1500,
                    color TEXT,
                    is_seed INTEGER DEFAULT 0,
                    archived INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            self._ensure_columns(
                conn, "personas", {"compression_temperature": "REAL DEFAULT NULL"}
            )
            conn.execute("""
                CREATE TABLE IF NOT EXISTS persona_beliefs (
                    persona_id TEXT NOT NULL,
                    key TEXT NOT NULL,
                    value TEXT,
                    confidence REAL DEFAULT 0.5,
                    source TEXT,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (persona_id, key)
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS persona_interactions (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    persona_id TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    ref_id TEXT,
                    topic TEXT,
                    prompt TEXT,
                    outcome TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_interactions_persona "
                "ON persona_interactions(persona_id, seq)"
            )
            conn.execute("""
                CREATE TABLE IF NOT EXISTS persona_competence (
                    persona_id TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    score REAL DEFAULT 0.5,
                    samples INTEGER DEFAULT 0,
                    last_seen_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (persona_id, topic)
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def _load_persona(self, conn: sqlite3.Connection, persona_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM personas WHERE persona_id = ?", (persona_id,)
        ).fetchone()
        if row is None:
            return None
        return {
            "persona_id": row["persona_id"],
            "name": row["name"],
            "model": row["model"],
            "system_prompt": row["system_prompt"],
            "capabilities": json.loads(row["capabilities"]) if row["capabilities"] else [],
            "requests_per_minute": row["requests_per_minute"],
            "requests_per_day": row["requests_per_day"],
            "color": row["color"],
            "is_seed": bool(row["is_seed"]),
            "archived": bool(row["archived"]),
            "compression_temperature": row["compression_temperature"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def seed_defaults(self, definitions: list[dict]) -> int:
        """INSERT OR IGNORE by name -- idempotent across repeated calls."""
        conn = sqlite3.connect(self.db_path)
        inserted = 0
        try:
            for definition in definitions:
                persona_id = definition.get("persona_id") or str(uuid4())
                cur = conn.execute(
                    """INSERT OR IGNORE INTO personas
                           (persona_id, name, model, system_prompt, capabilities,
                            requests_per_minute, requests_per_day, color, is_seed,
                            compression_temperature)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)""",
                    (
                        persona_id,
                        definition["name"],
                        definition["model"],
                        definition.get("system_prompt", ""),
                        json.dumps(list(definition.get("capabilities", []))),
                        definition.get("requests_per_minute", 15),
                        definition.get("requests_per_day", 1500),
                        definition.get("color"),
                        definition.get("compression_temperature"),
                    ),
                )
                if cur.rowcount:
                    inserted += 1
                else:
                    # Sync updated attributes (such as model ID changes) for seed personas
                    conn.execute(
                        "UPDATE personas SET model = ? WHERE name = ? AND is_seed = 1",
                        (definition["model"], definition["name"]),
                    )
            conn.commit()
        finally:
            conn.close()
        return inserted

    def list_personas(self, include_archived: bool = False) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = "SELECT persona_id FROM personas"
            if not include_archived:
                query += " WHERE archived = 0"
            query += " ORDER BY created_at ASC"
            rows = conn.execute(query).fetchall()
            return [self._load_persona(conn, row["persona_id"]) for row in rows]
        finally:
            conn.close()

    def get_persona(self, persona_id: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            return self._load_persona(conn, persona_id)
        finally:
            conn.close()

    def get_by_name(self, name: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT persona_id FROM personas WHERE name = ?", (name,)
            ).fetchone()
            if row is None:
                return None
            return self._load_persona(conn, row["persona_id"])
        finally:
            conn.close()

    def create_persona(
        self,
        name: str,
        model: str,
        system_prompt: str = "",
        capabilities=(),
        requests_per_minute: int = 15,
        requests_per_day: int = 1500,
        color: str | None = None,
        compression_temperature: float | None = None,
    ) -> dict:
        persona_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO personas
                       (persona_id, name, model, system_prompt, capabilities,
                        requests_per_minute, requests_per_day, color, is_seed,
                        compression_temperature)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)""",
                (
                    persona_id,
                    name,
                    model,
                    system_prompt,
                    json.dumps(list(capabilities)),
                    requests_per_minute,
                    requests_per_day,
                    color,
                    compression_temperature,
                ),
            )
            conn.commit()
            return self._load_persona(conn, persona_id)
        finally:
            conn.close()

    def update_persona(self, persona_id: str, **fields) -> dict | None:
        allowed = {
            "name", "model", "system_prompt", "capabilities",
            "requests_per_minute", "requests_per_day", "color", "archived",
            "compression_temperature",
        }
        json_fields = {"capabilities"}
        bool_fields = {"archived"}
        updates = {k: v for k, v in fields.items() if k in allowed}
        conn = sqlite3.connect(self.db_path)
        try:
            if not updates:
                return self._load_persona(conn, persona_id)

            set_clauses = []
            values = []
            for key, value in updates.items():
                set_clauses.append(f"{key} = ?")
                if key in json_fields:
                    values.append(json.dumps(list(value)))
                elif key in bool_fields:
                    values.append(1 if value else 0)
                else:
                    values.append(value)
            set_clauses.append("updated_at = CURRENT_TIMESTAMP")
            values.append(persona_id)

            conn.execute(
                f"UPDATE personas SET {', '.join(set_clauses)} WHERE persona_id = ?",
                values,
            )
            conn.commit()
            return self._load_persona(conn, persona_id)
        finally:
            conn.close()

    def delete_persona(self, persona_id: str) -> None:
        """Archives (soft-delete) if the persona is a seed, otherwise hard-deletes."""
        conn = sqlite3.connect(self.db_path)
        try:
            row = conn.execute(
                "SELECT is_seed FROM personas WHERE persona_id = ?", (persona_id,)
            ).fetchone()
            if row is None:
                return
            if row[0]:
                conn.execute(
                    "UPDATE personas SET archived = 1, updated_at = CURRENT_TIMESTAMP "
                    "WHERE persona_id = ?",
                    (persona_id,),
                )
            else:
                conn.execute("DELETE FROM persona_beliefs WHERE persona_id = ?", (persona_id,))
                conn.execute("DELETE FROM persona_interactions WHERE persona_id = ?", (persona_id,))
                conn.execute("DELETE FROM persona_competence WHERE persona_id = ?", (persona_id,))
                conn.execute("DELETE FROM personas WHERE persona_id = ?", (persona_id,))
            conn.commit()
        finally:
            conn.close()

    def fork_persona(self, persona_id: str, new_name: str) -> dict:
        conn = sqlite3.connect(self.db_path)
        try:
            source = self._load_persona(conn, persona_id)
            if source is None:
                raise ValueError(f"Unknown persona_id: {persona_id}")
            new_id = str(uuid4())
            conn.execute(
                """INSERT INTO personas
                       (persona_id, name, model, system_prompt, capabilities,
                        requests_per_minute, requests_per_day, color, is_seed,
                        compression_temperature)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)""",
                (
                    new_id,
                    new_name,
                    source["model"],
                    source["system_prompt"],
                    json.dumps(source["capabilities"]),
                    source["requests_per_minute"],
                    source["requests_per_day"],
                    source["color"],
                    source.get("compression_temperature"),
                ),
            )
            conn.commit()
            return self._load_persona(conn, new_id)
        finally:
            conn.close()

    def save_belief(self, persona_id: str, key: str, value, confidence: float = 0.5, source: str | None = None) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO persona_beliefs (persona_id, key, value, confidence, source)
                   VALUES (?, ?, ?, ?, ?)
                   ON CONFLICT(persona_id, key) DO UPDATE SET
                       value=excluded.value,
                       confidence=excluded.confidence,
                       source=excluded.source,
                       updated_at=CURRENT_TIMESTAMP""",
                (persona_id, key, json.dumps(value), confidence, source),
            )
            conn.commit()
        finally:
            conn.close()

    def load_beliefs(self, persona_id: str) -> dict[str, dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT key, value, confidence, source, updated_at FROM persona_beliefs "
                "WHERE persona_id = ?",
                (persona_id,),
            ).fetchall()
            return {
                row["key"]: {
                    "value": json.loads(row["value"]) if row["value"] is not None else None,
                    "confidence": row["confidence"],
                    "source": row["source"],
                    "updated_at": row["updated_at"],
                }
                for row in rows
            }
        finally:
            conn.close()

    def log_interaction(
        self,
        persona_id: str,
        kind: str,
        ref_id: str | None = None,
        topic: str | None = None,
        prompt: str | None = None,
        outcome=None,
    ) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO persona_interactions
                       (persona_id, kind, ref_id, topic, prompt, outcome)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (persona_id, kind, ref_id, topic, prompt, json.dumps(outcome) if outcome is not None else None),
            )
            conn.commit()
        finally:
            conn.close()

    def list_interactions(self, persona_id: str, limit: int = 50) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """SELECT seq, kind, ref_id, topic, prompt, outcome, created_at
                   FROM persona_interactions WHERE persona_id = ?
                   ORDER BY seq DESC LIMIT ?""",
                (persona_id, limit),
            ).fetchall()
            return [
                {
                    "seq": row["seq"],
                    "kind": row["kind"],
                    "ref_id": row["ref_id"],
                    "topic": row["topic"],
                    "prompt": row["prompt"],
                    "outcome": json.loads(row["outcome"]) if row["outcome"] else None,
                    "created_at": row["created_at"],
                }
                for row in rows
            ]
        finally:
            conn.close()

    def bump_competence(self, persona_id: str, topic: str, delta: float) -> dict:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT score, samples FROM persona_competence WHERE persona_id = ? AND topic = ?",
                (persona_id, topic),
            ).fetchone()
            if row is None:
                score = max(0.0, min(1.0, 0.5 + delta))
                samples = 1
            else:
                score = max(0.0, min(1.0, row["score"] + delta))
                samples = row["samples"] + 1
            conn.execute(
                """INSERT INTO persona_competence (persona_id, topic, score, samples, last_seen_at)
                   VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                   ON CONFLICT(persona_id, topic) DO UPDATE SET
                       score=excluded.score,
                       samples=excluded.samples,
                       last_seen_at=CURRENT_TIMESTAMP""",
                (persona_id, topic, score, samples),
            )
            conn.commit()
            return {
                "persona_id": persona_id,
                "topic": topic,
                "score": score,
                "samples": samples,
            }
        finally:
            conn.close()

    def competence(self, persona_id: str) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT topic, score, samples, last_seen_at FROM persona_competence "
                "WHERE persona_id = ? ORDER BY topic ASC",
                (persona_id,),
            ).fetchall()
            return [dict(row) for row in rows]
        finally:
            conn.close()
