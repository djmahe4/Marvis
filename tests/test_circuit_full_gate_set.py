# tests/test_circuit_full_gate_set.py
"""Tests for the 9 gates added on top of the original H/X/CNOT/MEASURE/RY
set (Y, Z, RX, RZ, S, SDG, T, TDG, CZ, SWAP, BARRIER semantics), plus the
mermaid rendering and unknown-gate validation added alongside them."""

import pytest

from marvis.quantum.circuit import GateOp, compile_circuit


def test_compile_circuit_rejects_unknown_gate() -> None:
    gates = [GateOp(gate="BOGUS", qubit=0, column=0)]
    with pytest.raises(ValueError, match="Unknown gate"):
        compile_circuit(1, gates, {}, {})


def test_y_gate_sets_reframe_and_adversarial_stance() -> None:
    gates = [GateOp(gate="Y", qubit=0, column=0)]
    compiled = compile_circuit(1, gates, {}, {})
    lane = compiled["lanes"][0]
    assert lane["reframe"] is True
    assert lane["stance"] == "adversarial"


def test_z_gate_sets_negative_polarity() -> None:
    gates = [GateOp(gate="Z", qubit=0, column=0)]
    compiled = compile_circuit(1, gates, {}, {})
    assert compiled["lanes"][0]["polarity"] == -1


def test_rx_gate_scales_branch_factor_and_is_emitted() -> None:
    gates = [
        GateOp(gate="H", qubit=0, column=0),
        GateOp(gate="RX", qubit=0, column=1, param=1.0),
    ]
    compiled = compile_circuit(1, gates, {}, {}, max_branches=3)
    lane = compiled["lanes"][0]
    assert lane["breadth"] == 1.0
    assert lane["branch_factor"] == 2  # min(max_branches, 1 * (1 + 1.0))
    assert compiled["rx_gates"] == [{"qubit": 0, "column": 1, "param": 1.0}]


def test_rz_gate_sets_confidence_bias_and_is_emitted() -> None:
    gates = [GateOp(gate="RZ", qubit=0, column=0, param=1.0)]
    compiled = compile_circuit(1, gates, {}, {})
    assert compiled["lanes"][0]["confidence_bias"] == pytest.approx(1.0)
    assert compiled["rz_gates"] == [{"qubit": 0, "column": 0, "param": 1.0}]


@pytest.mark.parametrize(
    "gate,expected_delta",
    [("S", 0.25), ("SDG", -0.25), ("T", 0.125), ("TDG", -0.125)],
)
def test_phase_gates_set_phase_offset_and_are_emitted(gate: str, expected_delta: float) -> None:
    gates = [GateOp(gate=gate, qubit=0, column=0)]
    compiled = compile_circuit(1, gates, {}, {})
    assert compiled["lanes"][0]["phase_offset"] == pytest.approx(expected_delta)
    assert compiled["phase_gates"] == [{"qubit": 0, "column": 0, "delta": expected_delta}]


def test_cz_gate_is_symmetric_and_couples_both_lanes() -> None:
    gates = [GateOp(gate="CZ", qubit=0, column=0, target=1)]
    compiled = compile_circuit(2, gates, {}, {})
    assert compiled["entanglement_pairs"] == [
        {"control": 0, "target": 1, "column": 0, "symmetric": True}
    ]
    assert compiled["lanes"][0]["entangled_with"] == [1]
    assert compiled["lanes"][1]["entangled_with"] == [0]


def test_swap_gate_emits_swap_columns() -> None:
    gates = [GateOp(gate="SWAP", qubit=0, column=0, target=1)]
    compiled = compile_circuit(2, gates, {}, {})
    assert compiled["swap_columns"] == [{"a": 0, "b": 1, "column": 0}]


def test_barrier_gate_emits_barrier_columns() -> None:
    gates = [GateOp(gate="BARRIER", qubit=0, column=2)]
    compiled = compile_circuit(1, gates, {}, {})
    assert compiled["barrier_columns"] == [2]


def test_ry_gate_still_emitted_as_ry_gates_fixing_dead_read() -> None:
    """circuit_runner.py used to read compiled['ry_gates'] which
    compile_circuit never populated -- apply_ry was dead code in practice."""
    gates = [GateOp(gate="RY", qubit=0, column=1, param=0.6)]
    compiled = compile_circuit(1, gates, {}, {})
    assert compiled["ry_gates"] == [{"qubit": 0, "column": 1, "param": 0.6}]


def test_mermaid_output_present_and_well_formed() -> None:
    gates = [
        GateOp(gate="H", qubit=0, column=0),
        GateOp(gate="H", qubit=1, column=0),
        GateOp(gate="CZ", qubit=0, column=1, target=1),
        GateOp(gate="MEASURE", qubit=0, column=2),
    ]
    compiled = compile_circuit(2, gates, {}, {})
    mermaid = compiled["mermaid"]
    assert mermaid.startswith("graph LR")
    assert "subgraph L0" in mermaid
    assert "subgraph L1" in mermaid
    assert "<-->" in mermaid  # CZ symmetric edge
    assert "MEASURE" in mermaid
