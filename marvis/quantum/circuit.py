# marvis/quantum/circuit.py
"""Gate-based circuit representation -- the richer, additive model that sits
alongside (and never replaces) the legacy `list[list[str]]` circuit format
consumed by `circuit_to_reasoning_config`.

`compile_circuit` is deliberately implemented *in terms of*
`circuit_to_reasoning_config` (via `gates_to_legacy`) rather than
reimplementing its gate-counting logic, so the two can never drift apart --
the equivalence is structural, not just tested.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from marvis.quantum.mermaid import circuit_to_mermaid
from marvis.quantum.reasoning import circuit_to_reasoning_config

# Local, additive copy of the analysis angles used to seed unbound lanes.
# Kept in sync with marvis.api.state.RESEARCH_ANALYSIS_ANGLES (and the
# identical list in marvis.api.routers.research) by convention -- this
# module intentionally does not import marvis.api.state to avoid a
# quantum -> api import cycle (state.py already imports marvis.quantum.*).
RESEARCH_ANALYSIS_ANGLES: list[str] = [
    "Thematic synthesis of key topics across sources",
    "Cross-source correlation and notable overlaps",
    "Emerging or contrarian signals worth flagging",
]

# The full 16-symbol palette. H/X/CNOT/MEASURE/RY keep byte-identical
# semantics to the original 5-gate set; everything else here is additive.
VALID_GATES = {
    "H", "X", "Y", "Z", "RX", "RY", "RZ", "S", "SDG", "T", "TDG",
    "CNOT", "CX", "CZ", "SWAP", "MEASURE", "BARRIER",
}

# Gates that carry a continuous `param` (rotation angle / intensity).
PARAM_GATES = {"RX", "RY", "RZ"}

# Two-qubit gates that use `target`.
TWO_QUBIT_GATES = {"CNOT", "CX", "CZ", "SWAP"}

# Fixed confidence phase nudges for the discrete phase gates.
PHASE_GATES: dict[str, float] = {"S": 0.25, "SDG": -0.25, "T": 0.125, "TDG": -0.125}


@dataclass(slots=True)
class GateOp:
    """One placed gate in the grid: (qubit lane, time-step column).

    gate: H | X | Y | Z | RX | RY | RZ | S | SDG | T | TDG
        | CNOT (CX) | CZ | SWAP | MEASURE | BARRIER
    """

    gate: str
    qubit: int  # control qubit for CNOT/CZ/SWAP, else the acting qubit
    column: int  # explicit time-step index
    target: int | None = None  # CNOT/CZ/SWAP target
    param: float | None = None  # RX/RY/RZ angle, 0..1
    label: str | None = None  # user annotation / hypothesis seed


def legacy_to_gates(circuit: list[list[str]]) -> list[GateOp]:
    """Convert a legacy `list[list[str]]` circuit (one gate-name list per
    qubit row) into explicit `GateOp`s. `column` is the index of the gate
    within its row; a `CNOT`'s target lane is `(qubit + 1) % qubit_count`,
    matching the Circuit Builder's original adjacent-qubit convention."""
    qubit_count = len(circuit)
    gates: list[GateOp] = []
    for qubit, row in enumerate(circuit):
        for column, gate_name in enumerate(row):
            if gate_name in TWO_QUBIT_GATES:
                target = (qubit + 1) % qubit_count if qubit_count else None
                gates.append(GateOp(gate=gate_name, qubit=qubit, column=column, target=target))
            else:
                gates.append(GateOp(gate=gate_name, qubit=qubit, column=column))
    return gates


def gates_to_legacy(gates: list[GateOp], qubit_count: int) -> list[list[str]]:
    """Lossy inverse of `legacy_to_gates`: reduce back to one gate-name list
    per qubit row, ordered by column. Target/param/label information does
    not survive -- the legacy format never carried it."""
    rows: list[list[tuple[int, str]]] = [[] for _ in range(qubit_count)]
    for gate in gates:
        if 0 <= gate.qubit < qubit_count:
            rows[gate.qubit].append((gate.column, gate.gate))
    return [[name for _, name in sorted(row, key=lambda pair: pair[0])] for row in rows]


def _resolve_persona(persona_id: Any, personas: dict[str, dict]) -> dict | None:
    if not persona_id:
        return None
    return personas.get(str(persona_id))


def compile_circuit(
    qubit_count: int,
    gates: list[GateOp],
    bindings: dict[str, str] | None,
    personas: dict[str, dict] | None = None,
    max_branches: int = 3,
) -> dict[str, Any]:
    """Compile a gate-based circuit into a superset of the legacy reasoning
    config: every legacy key (`branches`, `entanglement_strength`, `invert`,
    `reasoning_depth`, `gate_counts`) with byte-identical semantics for an
    equivalent legacy circuit, plus the richer per-lane breakdown.

    An unknown/deleted `persona_id` in `bindings` (no FK exists on the
    circuit's saved bindings) is treated as an unbound lane -- it must never
    raise -- and falls back to `RESEARCH_ANALYSIS_ANGLES`.

    Raises `ValueError` for any gate name outside `VALID_GATES` -- the one
    case this function is allowed to raise on, since a bad gate name can
    never come from the Circuit Studio palette, only from a malformed
    request.
    """
    bindings = bindings or {}
    personas = personas or {}

    for gate in gates:
        if gate.gate not in VALID_GATES:
            raise ValueError(f"Unknown gate: {gate.gate}")

    legacy = gates_to_legacy(gates, qubit_count)
    base = circuit_to_reasoning_config(legacy, max_branches=max_branches)

    columns = max((gate.column for gate in gates), default=-1) + 1

    lanes: list[dict[str, Any]] = []
    for qubit in range(qubit_count):
        raw_persona_id = bindings.get(str(qubit))
        persona = _resolve_persona(raw_persona_id, personas)
        # Unknown/deleted persona_id -> unbound lane, never raise.
        persona_id = raw_persona_id if persona is not None else None
        persona_name = persona["name"] if persona is not None else None

        lane_gates = [gate for gate in gates if gate.qubit == qubit]
        h_count = sum(1 for gate in lane_gates if gate.gate == "H")
        x_count = sum(1 for gate in lane_gates if gate.gate == "X")
        y_count = sum(1 for gate in lane_gates if gate.gate == "Y")
        z_count = sum(1 for gate in lane_gates if gate.gate == "Z")
        ry_gates = [gate for gate in lane_gates if gate.gate == "RY" and gate.param is not None]
        rx_gates = [gate for gate in lane_gates if gate.gate == "RX" and gate.param is not None]
        rz_gates = [gate for gate in lane_gates if gate.gate == "RZ" and gate.param is not None]

        entangled_with = sorted(
            {
                gate.target
                for gate in lane_gates
                if gate.gate in ("CNOT", "CX", "CZ") and gate.target is not None
            }
            | {
                gate.qubit
                for gate in gates
                if gate.gate in ("CNOT", "CX", "CZ") and gate.target == qubit
            }
        )

        breadth = rx_gates[-1].param if rx_gates and rx_gates[-1].param is not None else 0.0
        branch_factor = min(max(h_count, 1), max_branches)
        if breadth:
            branch_factor = min(max_branches, round(branch_factor * (1 + breadth)))

        lanes.append(
            {
                "qubit": qubit,
                "persona_id": persona_id,
                "persona_name": persona_name,
                "fallback_angle": (
                    None
                    if persona_id
                    else RESEARCH_ANALYSIS_ANGLES[qubit % len(RESEARCH_ANALYSIS_ANGLES)]
                ),
                "branch_factor": branch_factor,
                "stance": "adversarial" if (x_count > 0 or y_count > 0) else "neutral",
                "reframe": y_count > 0,
                "polarity": -1 if z_count > 0 else 1,
                "breadth": breadth,
                "intensity": ry_gates[-1].param if ry_gates else 0.5,
                "confidence_bias": (
                    (rz_gates[-1].param - 0.5) * 2
                    if rz_gates and rz_gates[-1].param is not None
                    else 0.0
                ),
                "phase_offset": sum(
                    PHASE_GATES.get(gate.gate, 0.0) for gate in lane_gates if gate.gate in PHASE_GATES
                ),
                "depth": len(lane_gates),
                "entangled_with": entangled_with,
            }
        )

    entanglement_pairs = [
        {
            "control": gate.qubit,
            "target": gate.target,
            "column": gate.column,
            "symmetric": gate.gate == "CZ",
        }
        for gate in gates
        if gate.gate in ("CNOT", "CX", "CZ") and gate.target is not None
    ]
    measurement_columns = sorted({gate.column for gate in gates if gate.gate == "MEASURE"})

    ry_gates_out = [
        {"qubit": gate.qubit, "column": gate.column, "param": gate.param}
        for gate in gates
        if gate.gate == "RY" and gate.param is not None
    ]
    rx_gates_out = [
        {"qubit": gate.qubit, "column": gate.column, "param": gate.param}
        for gate in gates
        if gate.gate == "RX" and gate.param is not None
    ]
    rz_gates_out = [
        {"qubit": gate.qubit, "column": gate.column, "param": gate.param}
        for gate in gates
        if gate.gate == "RZ" and gate.param is not None
    ]
    phase_gates_out = [
        {"qubit": gate.qubit, "column": gate.column, "delta": PHASE_GATES[gate.gate]}
        for gate in gates
        if gate.gate in PHASE_GATES
    ]
    swap_columns = [
        {"a": gate.qubit, "b": gate.target, "column": gate.column}
        for gate in gates
        if gate.gate == "SWAP" and gate.target is not None
    ]
    barrier_columns = sorted({gate.column for gate in gates if gate.gate == "BARRIER"})

    compiled = dict(base)
    compiled.update(
        {
            "qubit_count": qubit_count,
            "columns": columns,
            "lanes": lanes,
            "entanglement_pairs": entanglement_pairs,
            "measurement_columns": measurement_columns,
            "requires_hitl": bool(measurement_columns),
            "ry_gates": ry_gates_out,
            "rx_gates": rx_gates_out,
            "rz_gates": rz_gates_out,
            "phase_gates": phase_gates_out,
            "swap_columns": swap_columns,
            "barrier_columns": barrier_columns,
        }
    )
    compiled["mermaid"] = circuit_to_mermaid(compiled)
    return compiled
