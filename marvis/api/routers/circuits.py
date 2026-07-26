"""Circuit compilation routes.

`POST /api/v1/circuit/compile` is the legacy endpoint and its request and
response shapes are frozen -- `circuit_to_reasoning_config` must stay
untouched. Richer, additive endpoints live alongside it.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from marvis.api import deps
from marvis.api.schemas import CircuitCompileRequest, CircuitCompileV2Request
from marvis.quantum.circuit import GateOp, compile_circuit as compile_circuit_v2
from marvis.quantum.reasoning import circuit_to_reasoning_config

router = APIRouter(prefix="/api/v1", tags=["circuits"])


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
