from marvis.quantum.reasoning import (
    MeasurementDecision,
    QuantumMemory,
    QuantumReasoningLoop,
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
