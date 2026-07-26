# marvis/quantum/circuit_store.py
"""Disk persistence for user-authored quantum circuits (persona reasoning DNA):
a gate grid plus a binding of each qubit lane to a persona.
"""
import json
import sqlite3
from uuid import uuid4


class CircuitStore:
    """Persists circuits: gates, qubit->persona bindings, and attachment."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS circuits (
                    circuit_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT,
                    qubit_count INTEGER NOT NULL DEFAULT 3,
                    gates TEXT DEFAULT '[]',
                    bindings TEXT DEFAULT '{}',
                    attached_persona_id TEXT,
                    attached_session_id TEXT,
                    is_seed INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_circuits_session "
                "ON circuits(attached_session_id)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_circuits_persona "
                "ON circuits(attached_persona_id)"
            )
            conn.commit()
        finally:
            conn.close()

    def _load_circuit(self, conn: sqlite3.Connection, circuit_id: str) -> dict | None:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM circuits WHERE circuit_id = ?", (circuit_id,)
        ).fetchone()
        if row is None:
            return None
        return {
            "circuit_id": row["circuit_id"],
            "name": row["name"],
            "description": row["description"],
            "qubit_count": row["qubit_count"],
            "gates": json.loads(row["gates"]) if row["gates"] else [],
            "bindings": json.loads(row["bindings"]) if row["bindings"] else {},
            "attached_persona_id": row["attached_persona_id"],
            "attached_session_id": row["attached_session_id"],
            "is_seed": bool(row["is_seed"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def seed_defaults(self, circuits: list[dict]) -> int:
        """INSERT OR IGNORE by name -- idempotent across repeated calls, same
        pattern as PersonaStore.seed_defaults. `circuits` entries look like
        `{"name", "description", "qubit_count", "gates", "bindings"}`."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        inserted = 0
        try:
            existing_names = {
                row["name"] for row in conn.execute("SELECT name FROM circuits WHERE is_seed = 1")
            }
            for circuit in circuits:
                if circuit["name"] in existing_names:
                    continue
                circuit_id = str(uuid4())
                conn.execute(
                    """INSERT INTO circuits
                           (circuit_id, name, description, qubit_count, gates, bindings, is_seed)
                       VALUES (?, ?, ?, ?, ?, ?, 1)""",
                    (
                        circuit_id,
                        circuit["name"],
                        circuit.get("description"),
                        circuit.get("qubit_count", 3),
                        json.dumps(circuit.get("gates", [])),
                        json.dumps(circuit.get("bindings", {})),
                    ),
                )
                inserted += 1
            conn.commit()
        finally:
            conn.close()
        return inserted

    def list_circuits(self, session_id: str | None = None, persona_id: str | None = None) -> list[dict]:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            query = "SELECT circuit_id FROM circuits"
            clauses = []
            values = []
            if session_id is not None:
                clauses.append("attached_session_id = ?")
                values.append(session_id)
            if persona_id is not None:
                clauses.append("attached_persona_id = ?")
                values.append(persona_id)
            if clauses:
                query += " WHERE " + " AND ".join(clauses)
            query += " ORDER BY created_at ASC"
            rows = conn.execute(query, values).fetchall()
            return [self._load_circuit(conn, row["circuit_id"]) for row in rows]
        finally:
            conn.close()

    def get_circuit(self, circuit_id: str) -> dict | None:
        conn = sqlite3.connect(self.db_path)
        try:
            return self._load_circuit(conn, circuit_id)
        finally:
            conn.close()

    def create_circuit(
        self,
        name: str,
        description: str | None = None,
        qubit_count: int = 3,
        gates=None,
        bindings=None,
        is_seed: bool = False,
    ) -> dict:
        circuit_id = str(uuid4())
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO circuits
                       (circuit_id, name, description, qubit_count, gates, bindings, is_seed)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    circuit_id,
                    name,
                    description,
                    qubit_count,
                    json.dumps(gates or []),
                    json.dumps(bindings or {}),
                    1 if is_seed else 0,
                ),
            )
            conn.commit()
            return self._load_circuit(conn, circuit_id)
        finally:
            conn.close()

    def update_circuit(self, circuit_id: str, **fields) -> dict | None:
        allowed = {
            "name", "description", "qubit_count", "gates", "bindings",
            "attached_persona_id", "attached_session_id",
        }
        json_fields = {"gates", "bindings"}
        updates = {k: v for k, v in fields.items() if k in allowed}
        conn = sqlite3.connect(self.db_path)
        try:
            if not updates:
                return self._load_circuit(conn, circuit_id)

            set_clauses = []
            values = []
            for key, value in updates.items():
                set_clauses.append(f"{key} = ?")
                if key in json_fields:
                    values.append(json.dumps(value))
                else:
                    values.append(value)
            set_clauses.append("updated_at = CURRENT_TIMESTAMP")
            values.append(circuit_id)

            conn.execute(
                f"UPDATE circuits SET {', '.join(set_clauses)} WHERE circuit_id = ?",
                values,
            )
            conn.commit()
            return self._load_circuit(conn, circuit_id)
        finally:
            conn.close()

    def delete_circuit(self, circuit_id: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("DELETE FROM circuits WHERE circuit_id = ?", (circuit_id,))
            conn.commit()
        finally:
            conn.close()

    def attach(self, circuit_id: str, persona_id: str | None = None, session_id: str | None = None) -> dict | None:
        set_clauses = []
        values = []
        if persona_id is not None:
            set_clauses.append("attached_persona_id = ?")
            values.append(persona_id)
        if session_id is not None:
            set_clauses.append("attached_session_id = ?")
            values.append(session_id)
        conn = sqlite3.connect(self.db_path)
        try:
            if not set_clauses:
                return self._load_circuit(conn, circuit_id)
            set_clauses.append("updated_at = CURRENT_TIMESTAMP")
            values.append(circuit_id)
            conn.execute(
                f"UPDATE circuits SET {', '.join(set_clauses)} WHERE circuit_id = ?",
                values,
            )
            conn.commit()
            return self._load_circuit(conn, circuit_id)
        finally:
            conn.close()
