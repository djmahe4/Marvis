"""FastAPI app for Phase 1 Marvis orchestration and reasoning APIs."""

from __future__ import annotations

import os
from dataclasses import asdict
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from marvis.agents.orchestration import AgentDefinition, AgentRegistry, TaskOrchestrator
from marvis.quantum.reasoning import (
    MeasurementDecision,
    QuantumMemory,
    QuantumReasoningLoop,
)
from marvis.genai_client import GenAIClient


class SuperpositionRequest(BaseModel):
    """Input payload for spawning reasoning branches."""

    prompt: str
    candidate_paths: list[str] = Field(default_factory=list)


class EntanglementRequest(BaseModel):
    """Input payload for synchronizing shared state across branches."""

    shared_state: dict[str, Any]


class MeasurementRequest(BaseModel):
    """Input payload for HITL branch collapse."""

    selected_branch_id: str
    reviewer: str
    rationale: str


class TaskRequest(BaseModel):
    """Input payload for creating an orchestrated task."""

    capability: str
    payload: dict[str, Any] = Field(default_factory=dict)


class TaskCompleteRequest(BaseModel):
    """Input payload for completing an orchestrated task."""

    result: dict[str, Any] = Field(default_factory=dict)


class WebSocketHub:
    """Minimal websocket hub for broadcasting live system events."""

    def __init__(self) -> None:
        self.connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        """Accept and track a websocket connection."""
        await websocket.accept()
        self.connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        """Remove a websocket connection if present."""
        if websocket in self.connections:
            self.connections.remove(websocket)

    async def broadcast(self, message: dict[str, Any]) -> None:
        """Send a JSON event to all connected peers."""
        for connection in list(self.connections):
            await connection.send_json(message)


def handle_status_change(task) -> None:
    """Callback triggered on task status changes to broadcast WebSocket events."""
    import asyncio
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(ws_hub.broadcast({
            "type": f"task_{task.status}",
            "task_id": task.task_id,
            "task": asdict(task)
        }))
    except RuntimeError:
        pass


def _build_orchestrator() -> TaskOrchestrator:
    """Create orchestrator with Phase 1 default agent definitions and active client."""
    registry = AgentRegistry()
    registry.register(
        AgentDefinition(
            name="Quantum Researcher",
            model="gemma-4-31b-it",
            capabilities={"reasoning", "code", "quantum"},
            requests_per_day=1500,
        )
    )
    registry.register(
        AgentDefinition(
            name="Security Analyst",
            model="gemma-4-27b-a4b",
            capabilities={"security", "cve", "ctf"},
            requests_per_day=1500,
        )
    )
    registry.register(
        AgentDefinition(
            name="Knowledge Curator",
            model="gemini-flash-3.1-lite",
            capabilities={"search", "terminology", "wiki"},
            requests_per_day=500,
        )
    )
    
    primary_key = os.environ.get("GEMINI_API_KEY") or "DUMMY_PRIMARY_KEY"
    secondary_key = os.environ.get("GEMINI_API_KEY_SECONDARY")
    genai_client = GenAIClient(primary_key=primary_key, secondary_key=secondary_key)
    
    return TaskOrchestrator(
        registry=registry,
        max_parallel=2,
        genai_client=genai_client,
        on_status_change=handle_status_change
    )


app = FastAPI(title="Marvis", version="0.1.0")
ws_hub = WebSocketHub()
quantum_loop = QuantumReasoningLoop(memory=QuantumMemory(), max_branches=3)
orchestrator = _build_orchestrator()
reasoning_sessions: dict[str, dict[str, Any]] = {}


@app.get("/health")
def health() -> dict[str, str]:
    """Simple health probe endpoint."""
    return {"status": "ok"}


@app.post("/api/v1/reasoning/superposition")
async def create_superposition(request: SuperpositionRequest) -> dict[str, Any]:
    """Create a reasoning session with at most three branches."""
    session_id = str(uuid4())
    branches = quantum_loop.superposition(request.prompt, request.candidate_paths)
    reasoning_sessions[session_id] = {"step": 1, "branches": branches}
    await ws_hub.broadcast({"type": "superposition", "session_id": session_id})
    return {
        "session_id": session_id,
        "branches": [asdict(branch) for branch in branches],
    }


@app.post("/api/v1/reasoning/{session_id}/entangle")
async def apply_entanglement(
    session_id: str, request: EntanglementRequest
) -> dict[str, Any]:
    """Synchronize shared state for all branches in a reasoning session."""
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
    await ws_hub.broadcast({"type": "entanglement", "session_id": session_id})
    return {"branches": [asdict(branch) for branch in branches]}


@app.post("/api/v1/reasoning/{session_id}/measure")
async def collapse_measurement(
    session_id: str, request: MeasurementRequest
) -> dict[str, Any]:
    """Apply HITL decision to collapse branches to one final answer."""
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
    await ws_hub.broadcast({"type": "measurement", "session_id": session_id})
    return {"branch": asdict(collapsed)}


@app.post("/api/v1/tasks")
async def create_task(request: TaskRequest) -> dict[str, Any]:
    """Queue a task for capability-matched agent execution."""
    try:
        task = orchestrator.submit(request.capability, request.payload)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    await ws_hub.broadcast({"type": "task_submitted", "task_id": task.task_id})
    return asdict(task)


@app.post("/api/v1/tasks/{task_id}/complete")
async def complete_task(task_id: str, request: TaskCompleteRequest) -> dict[str, Any]:
    """Mark a running task complete and trigger queue progression."""
    if task_id not in orchestrator._tasks:
        raise HTTPException(status_code=404, detail="task not found")
    task = orchestrator.complete(task_id, request.result)
    await ws_hub.broadcast({"type": "task_completed", "task_id": task.task_id})
    return asdict(task)


@app.get("/api/v1/tasks/{task_id}")
def get_task(task_id: str) -> dict[str, Any]:
    """Fetch details for one orchestrated task."""
    if task_id not in orchestrator._tasks:
        raise HTTPException(status_code=404, detail="task not found")
    return asdict(orchestrator.get(task_id))


@app.websocket("/ws/agents")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """Websocket endpoint for real-time task and reasoning event updates."""
    await ws_hub.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_hub.disconnect(websocket)
