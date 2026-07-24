from marvis.quantum.reasoning import (
    MeasurementDecision,
    QuantumMemory,
    QuantumReasoningLoop,
    circuit_to_reasoning_config,
)


def test_superposition_caps_at_three_branches() -> None:
    loop = QuantumReasoningLoop(memory=QuantumMemory(), max_branches=3)

    branches = loop.superposition("prompt", ["a", "b", "c", "d"])

    assert len(branches) == 3
    assert [branch.branch_id for branch in branches] == ["b1", "b2", "b3"]


def test_measurement_collapses_selected_branch() -> None:
    loop = QuantumReasoningLoop(memory=QuantumMemory())
    branches = loop.superposition("prompt", ["a", "b", "c"])

    selected = loop.measurement(
        branches,
        MeasurementDecision(
            selected_branch_id="b2",
            reviewer="human",
            rationale="best path",
        ),
        step=2,
    )

    assert selected.branch_id == "b2"
    assert "reviewer:human" in selected.evidence


def test_quantum_memory_rewind_truncates_future() -> None:
    memory = QuantumMemory()
    loop = QuantumReasoningLoop(memory=memory)
    branches = loop.superposition("prompt", ["a", "b"])
    loop.entanglement(branches, {"shared": True}, step=2)
    loop.measurement(
        branches,
        MeasurementDecision(
            selected_branch_id="b1",
            reviewer="human",
            rationale="confirm",
        ),
        step=3,
    )

    rewound = memory.rewind(2)

    assert rewound.step == 2
    assert len(memory.timeline) == 2


def test_circuit_to_reasoning_config_empty_circuit_defaults_to_one_branch() -> None:
    config = circuit_to_reasoning_config([[], [], []])

    assert config["branches"] == 1
    assert config["entanglement_strength"] == 0.0
    assert config["invert"] is False
    assert config["reasoning_depth"] == 0


def test_circuit_to_reasoning_config_h_gates_open_branches_capped_at_max() -> None:
    circuit = [["H"], ["H"], ["H", "H"]]

    config = circuit_to_reasoning_config(circuit, max_branches=3)

    assert config["branches"] == 3
    assert config["gate_counts"]["H"] == 4
    assert config["reasoning_depth"] == 2


def test_circuit_to_reasoning_config_cnot_raises_entanglement_strength() -> None:
    circuit = [["H"], ["CNOT", "CNOT"], []]

    config = circuit_to_reasoning_config(circuit)

    assert config["entanglement_strength"] == 0.5
    assert config["gate_counts"]["CNOT"] == 2


def test_circuit_to_reasoning_config_x_gate_sets_invert_flag() -> None:
    circuit = [["H"], [], ["X"]]

    config = circuit_to_reasoning_config(circuit)

    assert config["invert"] is True


def test_circuit_to_reasoning_config_entanglement_strength_caps_at_one() -> None:
    circuit = [["CNOT"] * 10]

    config = circuit_to_reasoning_config(circuit)

    assert config["entanglement_strength"] == 1.0


def test_entanglement_uses_default_strength_when_unspecified() -> None:
    loop = QuantumReasoningLoop(memory=QuantumMemory())
    branches = loop.superposition("prompt", ["a"])

    updated = loop.entanglement(branches, {"shared": True}, step=2)

    assert updated[0].confidence == 0.6


def test_entanglement_applies_custom_strength_from_circuit_config() -> None:
    loop = QuantumReasoningLoop(memory=QuantumMemory())
    branches = loop.superposition("prompt", ["a"])

    updated = loop.entanglement(branches, {"shared": True}, step=2, entanglement_strength=0.5)

    assert updated[0].confidence == 1.0
