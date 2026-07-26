# tests/test_circuit_store_seed_defaults.py
"""CircuitStore.seed_defaults -- idempotent seed insertion, mirroring
PersonaStore.seed_defaults (marvis/api/state.py wires this in as the
default 'Default Research Pipeline' circuit, filling the previously-empty
is_seed column)."""

import os

from marvis.quantum.circuit_store import CircuitStore

DB_PATH = "tests/test_circuit_store_seed_defaults.db"

SAMPLE_CIRCUIT = {
    "name": "Default Research Pipeline",
    "description": "test seed",
    "qubit_count": 3,
    "gates": [{"gate": "H", "qubit": 0, "column": 0}],
    "bindings": {},
}


def _cleanup() -> None:
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)


def test_seed_defaults_inserts_once() -> None:
    _cleanup()
    try:
        store = CircuitStore(db_path=DB_PATH)
        inserted = store.seed_defaults([SAMPLE_CIRCUIT])
        assert inserted == 1
        circuits = store.list_circuits()
        assert len(circuits) == 1
        assert circuits[0]["is_seed"] is True
        assert circuits[0]["name"] == "Default Research Pipeline"
    finally:
        _cleanup()


def test_seed_defaults_is_idempotent() -> None:
    _cleanup()
    try:
        store = CircuitStore(db_path=DB_PATH)
        store.seed_defaults([SAMPLE_CIRCUIT])
        second = store.seed_defaults([SAMPLE_CIRCUIT])
        assert second == 0
        assert len(store.list_circuits()) == 1
    finally:
        _cleanup()
