"""Core quantum-inspired reasoning components."""

from __future__ import annotations

from copy import deepcopy
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any


@dataclass(slots=True)
class BranchState:
    """Represents one candidate reasoning branch in superposition."""

    branch_id: str
    hypothesis: str
    confidence: float = 0.5
    evidence: list[str] = field(default_factory=list)


@dataclass(slots=True)
class ReasoningSnapshot:
    """Immutable timeline snapshot for reversible quantum memory."""

    step: int
    branches: list[BranchState]
    entangled_state: dict[str, Any]
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))


@dataclass(slots=True)
class MeasurementDecision:
    """HITL measurement decision that collapses a branch."""

    selected_branch_id: str
    reviewer: str
    rationale: str


class QuantumMemory:
    """Stores reversible timeline snapshots and supports rewinding."""

    def __init__(self, store: Any | None = None) -> None:
        self._timeline: list[ReasoningSnapshot] = []
        self._store = store

    @property
    def timeline(self) -> list[ReasoningSnapshot]:
        """Return all known snapshots in chronological order."""
        return self._timeline

    def snapshot(
        self,
        step: int,
        branches: list[BranchState],
        entangled_state: dict[str, Any],
    ) -> ReasoningSnapshot:
        """Create a deep-copied snapshot to preserve temporal history."""
        snap = ReasoningSnapshot(
            step=step,
            branches=deepcopy(branches),
            entangled_state=deepcopy(entangled_state),
        )
        self._timeline.append(snap)
        if self._store is not None:
            self._store.append_snapshot(snap)
        return snap

    def latest(self) -> ReasoningSnapshot | None:
        """Return the latest snapshot if one exists."""
        if not self._timeline:
            return None
        return self._timeline[-1]

    def rewind(self, step: int) -> ReasoningSnapshot:
        """Rewind to a specific step and truncate future snapshots."""
        for index, snapshot in enumerate(self._timeline):
            if snapshot.step == step:
                self._timeline = self._timeline[: index + 1]
                if self._store is not None:
                    self._store.truncate_after_step(step)
                return snapshot
        raise ValueError(f"Unknown step: {step}")


def circuit_to_reasoning_config(circuit: list[list[str]], max_branches: int = 3) -> dict[str, Any]:
    """Derive a QLChain-style reasoning-loop configuration from a placed
    quantum circuit (one gate list per qubit row from the Circuit Builder).

    - `H` gates open new superposition branches (candidate hypothesis paths).
    - `CNOT` gates couple branches together, raising entanglement strength.
    - `X` gates flag a contrarian/inverted bias on the reasoning branches.
    - `reasoning_depth` is the longest gate sequence on any single qubit.
    """
    gate_counts = {"H": 0, "CNOT": 0, "X": 0}
    for qubit_gates in circuit:
        for gate in qubit_gates:
            if gate in gate_counts:
                gate_counts[gate] += 1

    branches = min(max(gate_counts["H"], 1), max_branches)
    entanglement_strength = min(1.0, gate_counts["CNOT"] * 0.25)
    invert = gate_counts["X"] > 0
    reasoning_depth = max((len(qubit_gates) for qubit_gates in circuit), default=0)

    return {
        "branches": branches,
        "entanglement_strength": entanglement_strength,
        "invert": invert,
        "reasoning_depth": reasoning_depth,
        "gate_counts": gate_counts,
    }


class QuantumReasoningLoop:
    """Implements superposition, entanglement, and measurement phases."""

    def __init__(self, memory: QuantumMemory, max_branches: int = 3) -> None:
        self.memory = memory
        self.max_branches = max_branches

    def superposition(
        self, prompt: str, candidate_paths: list[str]
    ) -> list[BranchState]:
        """Create up to `max_branches` branch states from candidate paths."""
        if not candidate_paths:
            candidate_paths = [prompt]
        branches = [
            BranchState(branch_id=f"b{idx + 1}", hypothesis=path)
            for idx, path in enumerate(candidate_paths[: self.max_branches])
        ]
        self.memory.snapshot(
            step=1, branches=branches, entangled_state={"prompt": prompt}
        )
        return branches

    def entanglement(
        self,
        branches: list[BranchState],
        shared_state: dict[str, Any],
        step: int,
        entanglement_strength: float = 0.1,
    ) -> list[BranchState]:
        """Apply interference-style updates from shared state across branches.

        `entanglement_strength` scales how much shared context raises branch
        confidence (e.g. derived from a compiled circuit's CNOT count)."""
        for branch in branches:
            branch.evidence.append(f"entangled:{sorted(shared_state.keys())}")
            if shared_state:
                branch.confidence = min(1.0, branch.confidence + entanglement_strength)
        self.memory.snapshot(step=step, branches=branches, entangled_state=shared_state)
        return branches

    def measurement(
        self, branches: list[BranchState], decision: MeasurementDecision, step: int
    ) -> BranchState:
        """Collapse to a single branch selected by human reviewer."""
        selected = next(
            (
                branch
                for branch in branches
                if branch.branch_id == decision.selected_branch_id
            ),
            None,
        )
        if selected is None:
            raise ValueError(f"Unknown branch: {decision.selected_branch_id}")
        selected.evidence.append(f"reviewer:{decision.reviewer}")
        selected.evidence.append(f"rationale:{decision.rationale}")
        self.memory.snapshot(
            step=step,
            branches=[selected],
            entangled_state={"measurement": decision.selected_branch_id},
        )
        return selected
