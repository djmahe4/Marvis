"""Quantum reasoning loop routes: superposition, entanglement, measurement."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException

from marvis.api import deps
from marvis.api.schemas import (
    EntanglementRequest,
    MeasurementRequest,
    SuperpositionRequest,
)
from marvis.quantum.reasoning import MeasurementDecision

router = APIRouter(prefix="/api/v1/reasoning", tags=["reasoning"])


@router.post("/superposition")
async def create_superposition(request: SuperpositionRequest) -> dict[str, Any]:
    """Create a reasoning session with at most three branches."""
    quantum_loop = deps.get_quantum_loop()
    reasoning_sessions = deps.get_reasoning_sessions()

    session_id = str(uuid4())
    branches = quantum_loop.superposition(request.prompt, request.candidate_paths)
    reasoning_sessions[session_id] = {"step": 1, "branches": branches}
    reasoning_store = deps.get_reasoning_store()
    if reasoning_store is not None:
        reasoning_store.save_session(session_id, 1, branches)
    await deps.get_ws_hub().broadcast({"type": "superposition", "session_id": session_id})
    return {
        "session_id": session_id,
        "branches": [asdict(branch) for branch in branches],
    }


@router.post("/{session_id}/entangle")
async def apply_entanglement(
    session_id: str, request: EntanglementRequest
) -> dict[str, Any]:
    """Synchronize shared state for all branches in a reasoning session."""
    quantum_loop = deps.get_quantum_loop()
    reasoning_sessions = deps.get_reasoning_sessions()

    session = reasoning_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    session["step"] += 1
    branches = quantum_loop.entanglement(
        session["branches"],
        request.shared_state,
        step=session["step"],
    )
    session["branches"] = branches
    reasoning_store = deps.get_reasoning_store()
    if reasoning_store is not None:
        reasoning_store.save_session(session_id, session["step"], branches)
    await deps.get_ws_hub().broadcast({"type": "entanglement", "session_id": session_id})
    return {"branches": [asdict(branch) for branch in branches]}


@router.post("/{session_id}/measure")
async def collapse_measurement(
    session_id: str, request: MeasurementRequest
) -> dict[str, Any]:
    """Apply HITL decision to collapse branches to one final answer."""
    quantum_loop = deps.get_quantum_loop()
    reasoning_sessions = deps.get_reasoning_sessions()

    session = reasoning_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    session["step"] += 1
    decision = MeasurementDecision(
        selected_branch_id=request.selected_branch_id,
        reviewer=request.reviewer,
        rationale=request.rationale,
    )
    try:
        collapsed = quantum_loop.measurement(
            session["branches"], decision, step=session["step"]
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    session["branches"] = [collapsed]
    reasoning_store = deps.get_reasoning_store()
    if reasoning_store is not None:
        reasoning_store.save_session(session_id, session["step"], [collapsed])
    await deps.get_ws_hub().broadcast({"type": "measurement", "session_id": session_id})
    return {"branch": asdict(collapsed)}


@router.post("/{session_id}/pause")
async def pause_session(session_id: str) -> dict[str, Any]:
    """Pause an active reasoning session on the backend."""
    reasoning_sessions = deps.get_reasoning_sessions()
    session = reasoning_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    session["status"] = "paused"
    await deps.get_ws_hub().broadcast({
        "type": "session_paused",
        "session_id": session_id,
    })
    return {"session_id": session_id, "status": "paused"}


@router.post("/{session_id}/resume")
async def resume_session(session_id: str) -> dict[str, Any]:
    """Resume a paused reasoning session on the backend."""
    reasoning_sessions = deps.get_reasoning_sessions()
    session = reasoning_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    session["status"] = "running"
    await deps.get_ws_hub().broadcast({
        "type": "session_resumed",
        "session_id": session_id,
    })
    return {"session_id": session_id, "status": "running"}


@router.get("/{session_id}")
async def get_reasoning_snapshot(
    session_id: str,
    reasoning_sessions: dict[str, Any] = Depends(deps.get_reasoning_sessions),
) -> dict[str, Any]:
    """Return current reasoning snapshot for a session."""
    session = reasoning_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    branches = session.get("branches", [])
    serialized_branches = [
        asdict(b) if hasattr(b, "__dataclass_fields__") else b for b in branches
    ]
    return {
        "session_id": session_id,
        "step": session.get("step", 0),
        "status": session.get("status", "running"),
        "branches": serialized_branches,
    }
