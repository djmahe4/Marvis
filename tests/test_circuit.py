# tests/test_circuit.py
"""Tests for the additive gate-based circuit model (marvis/quantum/circuit.py).

The single most valuable test here is the equivalence test: compile_circuit
must reproduce circuit_to_reasoning_config's legacy keys byte-identically
for an equivalent legacy circuit -- that is the entire back-compat contract
for Part 4.
"""

from marvis.quantum.circuit import (
    GateOp,
    compile_circuit,
    gates_to_legacy,
    legacy_to_gates,
)
from marvis.quantum.reasoning import circuit_to_reasoning_config

LEGACY_CIRCUIT = [["H"], ["CNOT"], ["X"]]


def test_compile_circuit_matches_legacy_config_for_equivalent_circuit() -> None:
    gates = legacy_to_gates(LEGACY_CIRCUIT)

    compiled = compile_circuit(len(LEGACY_CIRCUIT), gates, {}, {})
    legacy_config = circuit_to_reasoning_config(LEGACY_CIRCUIT)

    for key in ("branches", "entanglement_strength", "invert", "reasoning_depth", "gate_counts"):
        assert compiled[key] == legacy_config[key], key


def test_compile_circuit_matches_legacy_config_for_empty_circuit() -> None:
    circuit = [[], [], []]
    gates = legacy_to_gates(circuit)

    compiled = compile_circuit(3, gates, {}, {})
    legacy_config = circuit_to_reasoning_config(circuit)

    for key in ("branches", "entanglement_strength", "invert", "reasoning_depth", "gate_counts"):
        assert compiled[key] == legacy_config[key], key


def test_compile_circuit_matches_legacy_config_for_dense_circuit() -> None:
    circuit = [["H", "H"], ["H", "CNOT", "CNOT"], ["X", "CNOT"]]
    gates = legacy_to_gates(circuit)

    compiled = compile_circuit(3, gates, {}, {})
    legacy_config = circuit_to_reasoning_config(circuit, max_branches=3)

    for key in ("branches", "entanglement_strength", "invert", "reasoning_depth", "gate_counts"):
        assert compiled[key] == legacy_config[key], key


def test_legacy_to_gates_sets_column_and_cnot_target() -> None:
    gates = legacy_to_gates([["H", "CNOT"], ["X"]])

    by_gate = {(g.gate, g.qubit, g.column): g for g in gates}
    assert by_gate[("H", 0, 0)].target is None
    cnot = by_gate[("CNOT", 0, 1)]
    assert cnot.target == 1  # (0 + 1) % 2
    assert by_gate[("X", 1, 0)].qubit == 1


def test_gates_to_legacy_round_trips_simple_circuit() -> None:
    circuit = [["H"], ["CNOT"], ["X"]]
    gates = legacy_to_gates(circuit)

    assert gates_to_legacy(gates, len(circuit)) == circuit


def test_gates_to_legacy_orders_by_column() -> None:
    gates = [
        GateOp(gate="X", qubit=0, column=1),
        GateOp(gate="H", qubit=0, column=0),
    ]

    assert gates_to_legacy(gates, 1) == [["H", "X"]]


def test_compile_circuit_unbound_lane_has_no_persona_and_fallback_angle() -> None:
    gates = [GateOp(gate="H", qubit=0, column=0)]

    compiled = compile_circuit(2, gates, {}, {})

    lane0 = compiled["lanes"][0]
    assert lane0["persona_id"] is None
    assert lane0["persona_name"] is None
    assert lane0["fallback_angle"]


def test_compile_circuit_unknown_persona_id_falls_back_not_raises() -> None:
    gates = [GateOp(gate="H", qubit=0, column=0)]
    bindings = {"0": "deleted-persona-id"}

    compiled = compile_circuit(1, gates, bindings, personas={})

    lane0 = compiled["lanes"][0]
    assert lane0["persona_id"] is None
    assert lane0["persona_name"] is None
    assert lane0["fallback_angle"]


def test_compile_circuit_binds_known_persona_by_string_qubit_key() -> None:
    gates = [GateOp(gate="H", qubit=0, column=0)]
    bindings = {"0": "p1"}  # string key, as it comes back from JSON/DB
    personas = {"p1": {"persona_id": "p1", "name": "Research Scout"}}

    compiled = compile_circuit(1, gates, bindings, personas)

    lane0 = compiled["lanes"][0]
    assert lane0["persona_id"] == "p1"
    assert lane0["persona_name"] == "Research Scout"
    assert lane0["fallback_angle"] is None


def test_compile_circuit_cnot_produces_entanglement_pair_and_entangled_with() -> None:
    gates = [
        GateOp(gate="CNOT", qubit=0, column=0, target=1),
    ]

    compiled = compile_circuit(2, gates, {}, {})

    assert compiled["entanglement_pairs"] == [
        {"control": 0, "target": 1, "column": 0, "symmetric": False}
    ]
    assert compiled["lanes"][0]["entangled_with"] == [1]
    assert compiled["lanes"][1]["entangled_with"] == [0]


def test_compile_circuit_measure_sets_requires_hitl_and_columns() -> None:
    gates = [GateOp(gate="MEASURE", qubit=0, column=3)]

    compiled = compile_circuit(1, gates, {}, {})

    assert compiled["requires_hitl"] is True
    assert compiled["measurement_columns"] == [3]


def test_compile_circuit_x_gate_sets_adversarial_stance() -> None:
    gates = [GateOp(gate="X", qubit=0, column=0)]

    compiled = compile_circuit(1, gates, {}, {})

    assert compiled["lanes"][0]["stance"] == "adversarial"


def test_compile_circuit_ry_sets_intensity() -> None:
    gates = [GateOp(gate="RY", qubit=0, column=0, param=0.8)]

    compiled = compile_circuit(1, gates, {}, {})

    assert compiled["lanes"][0]["intensity"] == 0.8
