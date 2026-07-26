# marvis/quantum/circuit_runner.py
"""Column-by-column execution of a compiled circuit (see
marvis/quantum/circuit.py::compile_circuit). Unlike
`POST /api/v1/research/analyze`'s single global task, this submits one task
PER BOUND LANE, each routed to that lane's own persona via
`TaskOrchestrator.submit(agent_name=...)`.
"""

from __future__ import annotations

from dataclasses import asdict
from typing import Any
from uuid import uuid4


async def run_circuit(
    *,
    compiled: dict[str, Any],
    prompt: str,
    urls: list[str] | None,
    quantum_loop: Any,
    orchestrator: Any,
    persona_store: Any | None,
    ws_hub: Any,
    reasoning_sessions: dict[str, dict[str, Any]],
    ingest_parts: list[Any] | None = None,
) -> dict[str, Any]:
    """Execute a compiled circuit column by column.

    - Spawns superposition branches per bound lane (`compiled["lanes"]`).
    - Submits one task per bound lane, routed to that lane's persona.
    - Runs `reasoning_depth` entanglement rounds, snapshotting (and
      broadcasting) at each column boundary -- a depth-4 circuit produces
      4 timeline snapshots instead of the fixed 2 the old flat loop always
      produced.
    - CNOT pairs whose `column` matches the current round are passed to
      `entanglement(pairs=...)` so only the target lane absorbs evidence.
    - RY gates scale their lane's confidence via `apply_ry`.
    - A MEASURE gate at or before the current round halts the run early and
      sets `requires_hitl`, leaving branches awaiting the existing
      `POST /api/v1/reasoning/{id}/measure` route.

    Returns `{session_id, branches, task_ids, requires_hitl}`.
    """
    urls = urls or []
    lanes = compiled.get("lanes", [])
    bound_lanes = [lane for lane in lanes if lane.get("persona_id")]

    session_id = str(uuid4())
    branches = quantum_loop.superposition(
        prompt, [prompt], lanes=lanes, invert=bool(compiled.get("invert"))
    )
    reasoning_sessions[session_id] = {"step": 1, "branches": branches}
    await ws_hub.broadcast(
        {"type": "circuit_superposition", "session_id": session_id, "column": 0}
    )

    task_ids: list[str] = []
    for lane in bound_lanes:
        agent_name = lane.get("persona_name")
        persona_id = lane.get("persona_id")
        if not agent_name and persona_store is not None and persona_id is not None:
            persona = persona_store.get_persona(persona_id)
            agent_name = persona["name"] if persona else None
        if not agent_name:
            continue
        payload: dict[str, Any] = {"prompt": prompt}
        if ingest_parts:
            payload["parts"] = ingest_parts
        try:
            task = orchestrator.submit("research", payload, agent_name=agent_name)
        except ValueError:
            continue
        task_ids.append(task.task_id)

    entanglement_pairs = compiled.get("entanglement_pairs", [])
    ry_gates = compiled.get("ry_gates", [])
    rx_gates = compiled.get("rx_gates", [])
    rz_gates = compiled.get("rz_gates", [])
    phase_gates = compiled.get("phase_gates", [])
    swap_columns = compiled.get("swap_columns", [])
    barrier_columns = set(compiled.get("barrier_columns", []))
    measurement_columns = set(compiled.get("measurement_columns", []))
    requires_hitl = bool(compiled.get("requires_hitl"))
    base_strength = compiled.get("entanglement_strength", 0.1)

    depth = max(1, int(compiled.get("reasoning_depth", 1)))
    step = 2
    halted = False
    column = -1
    for column in range(depth):
        pairs_here = [pair for pair in entanglement_pairs if pair.get("column") == column] or None
        branches = quantum_loop.entanglement(
            branches,
            {"urls": urls, "column": column},
            step=step,
            entanglement_strength=base_strength,
            pairs=pairs_here,
        )
        for rx in rx_gates:
            if rx.get("column") == column:
                branches = quantum_loop.apply_rx(branches, rx["qubit"], rx.get("param", 0.5))
        for ry in ry_gates:
            if ry.get("column") == column:
                branches = quantum_loop.apply_ry(branches, ry["qubit"], ry.get("param", 0.5))
        for rz in rz_gates:
            if rz.get("column") == column:
                delta = (rz.get("param", 0.5) - 0.5) * 2
                branches = quantum_loop.apply_phase(branches, rz["qubit"], delta)
        for phase in phase_gates:
            if phase.get("column") == column:
                branches = quantum_loop.apply_phase(branches, phase["qubit"], phase.get("delta", 0.0))
        for swap in swap_columns:
            if swap.get("column") == column and swap.get("a") is not None and swap.get("b") is not None:
                branches = quantum_loop.swap_lanes(branches, swap["a"], swap["b"])

        reasoning_sessions[session_id] = {"step": step, "branches": branches}
        await ws_hub.broadcast(
            {"type": "circuit_entanglement", "session_id": session_id, "column": column}
        )
        step += 1

        if column in barrier_columns:
            branches = quantum_loop.barrier(branches, step)
            reasoning_sessions[session_id] = {"step": step, "branches": branches}
            await ws_hub.broadcast(
                {"type": "circuit_barrier", "session_id": session_id, "column": column}
            )
            step += 1

        if column in measurement_columns:
            requires_hitl = True
            halted = True
            break

    return {
        "session_id": session_id,
        "branches": [asdict(branch) for branch in branches],
        "task_ids": task_ids,
        "requires_hitl": requires_hitl,
        "halted_at_column": column if halted else None,
    }
