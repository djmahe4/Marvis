# marvis/quantum/mermaid.py
"""Render a compiled circuit (see `marvis.quantum.circuit.compile_circuit`)
as a Mermaid `graph LR` diagram of *reasoning flow* -- one subgraph per
lane, one node per spawned branch, edges for the coupling/rotation/phase
gates that act on that lane, in column order.

This renders the compiled semantics, not the raw drag-and-drop grid --
the diagram shows how reasoning propagates (branches, stances,
couplings, collapse), not where boxes sit on a grid. It is a pure
function of the `compiled` dict `compile_circuit` already produces, so
the diagram can never drift from the compiler's own semantics.
"""

from __future__ import annotations

from typing import Any


def _sanitize(text: str) -> str:
    """Mermaid node/edge labels can't contain quotes or newlines."""
    return text.replace('"', "'").replace("\n", " ").strip()


def _lane_class(lane: dict[str, Any]) -> str:
    if lane.get("polarity") == -1:
        return "skeptic"
    if lane.get("stance") == "adversarial":
        return "adversarial"
    return "neutral"


def circuit_to_mermaid(compiled: dict[str, Any]) -> str:
    """Build a Mermaid flowchart from a compiled circuit dict.

    Expects the keys `compile_circuit` produces: `lanes`, `entanglement_pairs`,
    `measurement_columns`, `swap_columns`, `barrier_columns`. Missing keys
    default to empty, so this also tolerates the legacy
    `circuit_to_reasoning_config` subset (renders an empty-ish diagram
    rather than raising).
    """
    lanes: list[dict[str, Any]] = compiled.get("lanes", [])
    entanglement_pairs: list[dict[str, Any]] = compiled.get("entanglement_pairs", [])
    measurement_columns: list[int] = compiled.get("measurement_columns", [])
    swap_columns: list[dict[str, Any]] = compiled.get("swap_columns", [])
    barrier_columns: list[int] = compiled.get("barrier_columns", [])

    lines: list[str] = ["graph LR"]

    for lane in lanes:
        qubit = lane["qubit"]
        persona_name = lane.get("persona_name")
        fallback = lane.get("fallback_angle")
        title = (
            f"q{qubit}: {_sanitize(persona_name)}"
            if persona_name
            else f"q{qubit}: unbound ({_sanitize(fallback or 'no angle')})"
        )
        lines.append(f'    subgraph L{qubit}["{title}"]')

        branch_factor = max(1, int(lane.get("branch_factor", 1)))
        prior = "adversarial" if lane.get("stance") == "adversarial" else "prior"
        prev_node = None
        for n in range(branch_factor):
            node = f"q{qubit}b{n}"
            label_bits = [f"q{qubit}b{n}", prior]
            if lane.get("reframe"):
                label_bits.append("reframe")
            if lane.get("polarity") == -1:
                label_bits.append("skeptic")
            edge_labels: list[str] = []
            if lane.get("breadth"):
                edge_labels.append(f"RX {lane['breadth']:.2f}")
            if lane.get("intensity") not in (None, 0.5):
                edge_labels.append(f"RY {lane['intensity']:.2f}")
            if lane.get("confidence_bias"):
                edge_labels.append(f"RZ {lane['confidence_bias']:+.2f}")
            if lane.get("phase_offset"):
                edge_labels.append(f"phase {lane['phase_offset']:+.3f}")

            lines.append(f'        {node}["{_sanitize(" / ".join(label_bits))}"]')
            if prev_node is not None and edge_labels:
                lines.append(f'        {prev_node} -->|"{_sanitize(", ".join(edge_labels))}"| {node}')
            prev_node = node

        lines.append("    end")
        lines.append(f"    class L{qubit} {_lane_class(lane)}")

    # Coupling edges, in column order.
    for pair in sorted(entanglement_pairs, key=lambda p: p.get("column", 0)):
        control, target, column = pair.get("control"), pair.get("target"), pair.get("column")
        if control is None or target is None:
            continue
        control_node = f"q{control}b0"
        target_node = f"q{target}b0"
        arrow = "<-->" if pair.get("symmetric") else "-->"
        lines.append(f'    {control_node} {arrow}|"c{column}"| {target_node}')

    for swap in swap_columns:
        a, b, column = swap.get("a"), swap.get("b"), swap.get("column")
        if a is None or b is None:
            continue
        lines.append(f'    q{a}b0 -.->|"swap c{column}"| q{b}b0')
        lines.append(f'    q{b}b0 -.->|"swap c{column}"| q{a}b0')

    for column in barrier_columns:
        node = f"barrier{column}"
        lines.append(f'    {node}{{"barrier c{column}"}}')
        lines.append(f"    class {node} measurement")
        for lane in lanes:
            qubit = lane["qubit"]
            branch_factor = max(1, int(lane.get("branch_factor", 1)))
            lines.append(f"    q{qubit}b{branch_factor - 1} --> {node}")

    for column in measurement_columns:
        node = f"measure{column}"
        lines.append(f'    {node}{{{{"MEASURE c{column}"}}}}')
        lines.append(f"    class {node} measurement")
        for lane in lanes:
            qubit = lane["qubit"]
            branch_factor = max(1, int(lane.get("branch_factor", 1)))
            lines.append(f"    q{qubit}b{branch_factor - 1} --> {node}")

    lines.append("    classDef adversarial fill:#f87171,stroke:#b91c1c,color:#1a0000")
    lines.append("    classDef neutral fill:#34d399,stroke:#065f46,color:#00190f")
    lines.append("    classDef skeptic fill:#fbbf24,stroke:#92400e,color:#1a1100")
    lines.append("    classDef measurement fill:#a78bfa,stroke:#4c1d95,color:#0d0021")

    return "\n".join(lines)
