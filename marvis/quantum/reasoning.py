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
    # Defaulted so ReasoningStore._branches_from_json still round-trips old
    # rows persisted before these fields existed.
    persona_id: str | None = None
    stance: str = "neutral"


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
        self,
        prompt: str,
        candidate_paths: list[str],
        *,
        lanes: list[dict[str, Any]] | None = None,
        invert: bool = False,
    ) -> list[BranchState]:
        """Create branch states from candidate paths.

        Default behaviour (no `lanes`) is unchanged: up to `max_branches`
        branches, ids `b1..bN`. When `lanes` is given (compiled circuit
        lanes from `compile_circuit`), branches are spawned per-lane instead:
        each lane's persona spawns `branch_factor` hypotheses with ids
        `q{q}b{n}`, carrying that lane's `persona_id` and `stance`. An `X`
        gate on a lane sets `stance="adversarial"`, prefixing the hypothesis
        with an inversion instruction and starting confidence low (a
        contrarian prior). `invert=True` flips the default framing of
        unbound lanes to a contrarian one as well, making the legacy
        `invert` flag from `circuit_to_reasoning_config` actually do
        something when routed through a circuit run.
        """
        if lanes:
            branches: list[BranchState] = []
            paths = candidate_paths or [prompt]
            for lane in lanes:
                qubit = lane.get("qubit", 0)
                persona_id = lane.get("persona_id")
                stance = lane.get("stance", "neutral")
                if stance == "neutral" and invert and persona_id is None:
                    stance = "adversarial"
                branch_factor = max(1, int(lane.get("branch_factor", 1)))
                for n in range(branch_factor):
                    path = paths[(qubit + n) % len(paths)]
                    hypothesis = path
                    confidence = 0.5
                    if stance == "adversarial":
                        hypothesis = f"[contrarian] Challenge and invert this: {path}"
                        confidence = 0.35
                    branches.append(
                        BranchState(
                            branch_id=f"q{qubit}b{n}",
                            hypothesis=hypothesis,
                            confidence=confidence,
                            persona_id=persona_id,
                            stance=stance,
                        )
                    )
            self.memory.snapshot(
                step=1, branches=branches, entangled_state={"prompt": prompt}
            )
            return branches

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
        *,
        pairs: list[dict[str, Any]] | None = None,
    ) -> list[BranchState]:
        """Apply interference-style updates from shared state across branches.

        `entanglement_strength` scales how much shared context raises branch
        confidence (e.g. derived from a compiled circuit's CNOT count).

        `pairs=None` (default) is the legacy, unchanged behaviour: every
        branch absorbs shared-state evidence uniformly. When `pairs` is
        given (compiled `entanglement_pairs`, each a `{control, target,
        column}` dict from a CNOT gate), only the branches belonging to
        lane `target` absorb lane `control`'s evidence, at that pair's own
        strength (falling back to `entanglement_strength` if the pair
        doesn't carry one) -- replacing the uniform bump with CNOT's actual
        control->target coupling.
        """
        if pairs:
            for branch in branches:
                branch.evidence.append(f"entangled:{sorted(shared_state.keys())}")
            for pair in pairs:
                target = pair.get("target")
                control = pair.get("control")
                if target is None:
                    continue
                strength = pair.get("strength", entanglement_strength)
                target_prefix = f"q{target}b"
                for branch in branches:
                    if branch.branch_id.startswith(target_prefix):
                        if shared_state:
                            branch.confidence = min(1.0, branch.confidence + strength)
                        branch.evidence.append(f"cnot:q{control}->q{target}")
            self.memory.snapshot(step=step, branches=branches, entangled_state=shared_state)
            return branches

        for branch in branches:
            branch.evidence.append(f"entangled:{sorted(shared_state.keys())}")
            if shared_state:
                branch.confidence = min(1.0, branch.confidence + entanglement_strength)
        self.memory.snapshot(step=step, branches=branches, entangled_state=shared_state)
        return branches

    def apply_ry(self, branches: list[BranchState], qubit: int, param: float) -> list[BranchState]:
        """RY(param) on lane `qubit` scales that lane's confidence delta --
        additive, so it never runs for legacy callers that never invoke it."""
        prefix = f"q{qubit}b"
        delta = 0.2 * max(0.0, min(1.0, param))
        for branch in branches:
            if branch.branch_id.startswith(prefix):
                branch.confidence = min(1.0, max(0.0, branch.confidence + delta))
                branch.evidence.append(f"ry:{param}")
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
