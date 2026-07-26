"""Circuit compilation routes.

`POST /api/v1/circuit/compile` is the legacy endpoint and its request and
response shapes are frozen -- `circuit_to_reasoning_config` must stay
untouched. Richer, additive endpoints live alongside it.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

import marvis.main as main_module
from marvis.api import deps
from marvis.api.deps import _require_circuit_store
from marvis.api.schemas import (
    AttachCircuitRequest,
    CircuitCompileRequest,
    CircuitCompileV2Request,
    CreateCircuitRequest,
    RunCircuitRequest,
    UpdateCircuitRequest,
)
from marvis.quantum.circuit import GateOp, compile_circuit as compile_circuit_v2
from marvis.quantum.circuit_runner import run_circuit
from marvis.quantum.reasoning import circuit_to_reasoning_config

router = APIRouter(prefix="/api/v1", tags=["circuits"])


def _compiled_from_stored(circuit: dict[str, Any]) -> dict[str, Any]:
    quantum_loop = deps.get_quantum_loop()
    persona_store = deps.resolve("persona_store")
    personas: dict[str, dict[str, Any]] = {}
    if persona_store is not None:
        for persona_id in set(circuit["bindings"].values()):
            persona = persona_store.get_persona(persona_id)
            if persona is not None:
                personas[persona_id] = persona
    gates = [GateOp(**gate) for gate in circuit["gates"]]
    return compile_circuit_v2(
        circuit["qubit_count"], gates, circuit["bindings"], personas,
        max_branches=quantum_loop.max_branches,
    )


@router.get("/circuits")
def list_circuits(session_id: str | None = None, persona_id: str | None = None) -> list[dict[str, Any]]:
    _require_circuit_store()
    return main_module.circuit_store.list_circuits(session_id=session_id, persona_id=persona_id)


@router.post("/circuits")
def create_circuit(request: CreateCircuitRequest) -> dict[str, Any]:
    _require_circuit_store()
    return main_module.circuit_store.create_circuit(
        name=request.name,
        description=request.description,
        qubit_count=request.qubit_count,
        gates=[gate.model_dump() for gate in request.gates],
        bindings=request.bindings,
    )


@router.get("/circuits/{circuit_id}")
def get_circuit(circuit_id: str) -> dict[str, Any]:
    _require_circuit_store()
    circuit = main_module.circuit_store.get_circuit(circuit_id)
    if circuit is None:
        raise HTTPException(status_code=404, detail="circuit not found")
    return circuit


@router.put("/circuits/{circuit_id}")
def update_circuit(circuit_id: str, request: UpdateCircuitRequest) -> dict[str, Any]:
    _require_circuit_store()
    fields = request.model_dump(exclude_unset=True)
    if "gates" in fields and fields["gates"] is not None:
        fields["gates"] = [gate if isinstance(gate, dict) else gate for gate in fields["gates"]]
    updated = main_module.circuit_store.update_circuit(circuit_id, **fields)
    if updated is None:
        raise HTTPException(status_code=404, detail="circuit not found")
    return updated


@router.delete("/circuits/{circuit_id}")
def delete_circuit(circuit_id: str) -> dict[str, Any]:
    _require_circuit_store()
    main_module.circuit_store.delete_circuit(circuit_id)
    return {"deleted": circuit_id}


@router.post("/circuits/{circuit_id}/attach")
def attach_circuit(circuit_id: str, request: AttachCircuitRequest) -> dict[str, Any]:
    _require_circuit_store()
    updated = main_module.circuit_store.attach(
        circuit_id, persona_id=request.persona_id, session_id=request.session_id
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="circuit not found")
    return updated


@router.post("/circuits/{circuit_id}/compile")
def compile_persisted_circuit(circuit_id: str) -> dict[str, Any]:
    _require_circuit_store()
    circuit = main_module.circuit_store.get_circuit(circuit_id)
    if circuit is None:
        raise HTTPException(status_code=404, detail="circuit not found")
    return _compiled_from_stored(circuit)


@router.post("/circuits/{circuit_id}/run")
async def run_persisted_circuit(circuit_id: str, request: RunCircuitRequest) -> dict[str, Any]:
    _require_circuit_store()
    circuit = main_module.circuit_store.get_circuit(circuit_id)
    if circuit is None:
        raise HTTPException(status_code=404, detail="circuit not found")
    compiled = _compiled_from_stored(circuit)
    return await run_circuit(
        compiled=compiled,
        prompt=request.prompt,
        urls=request.urls,
        quantum_loop=deps.get_quantum_loop(),
        orchestrator=deps.get_orchestrator(),
        persona_store=deps.resolve("persona_store"),
        ws_hub=deps.get_ws_hub(),
        reasoning_sessions=deps.get_reasoning_sessions(),
    )


@router.post("/circuit/compile")
def compile_circuit(request: CircuitCompileRequest) -> dict[str, Any]:
    """Derive a reasoning-loop configuration (branch count, entanglement
    strength, depth) from a placed quantum circuit. Deterministic — no LLM call."""
    quantum_loop = deps.get_quantum_loop()
    return circuit_to_reasoning_config(request.circuit, max_branches=quantum_loop.max_branches)


@router.post("/circuit/compile-v2")
def compile_circuit_v2_route(request: CircuitCompileV2Request) -> dict[str, Any]:
    """Additive, gate-based compiler: `{qubit_count, gates, bindings}` -> the
    richer superset reasoning config from `compile_circuit`. No persistence --
    the persisted-circuit route (`POST /api/v1/circuits/{id}/compile`) is a
    separate, later addition. Unknown/deleted persona ids in `bindings` fall
    back to an unbound lane rather than raising."""
    quantum_loop = deps.get_quantum_loop()
    persona_store = deps.resolve("persona_store")
    personas: dict[str, dict[str, Any]] = {}
    if persona_store is not None:
        for persona_id in set(request.bindings.values()):
            persona = persona_store.get_persona(persona_id)
            if persona is not None:
                personas[persona_id] = persona

    gates = [GateOp(**gate.model_dump()) for gate in request.gates]
    return compile_circuit_v2(
        request.qubit_count,
        gates,
        request.bindings,
        personas,
        max_branches=quantum_loop.max_branches,
    )
