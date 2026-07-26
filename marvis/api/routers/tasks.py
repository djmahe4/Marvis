"""Task orchestration routes plus the live-events websocket endpoint."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect

from marvis.api import deps
from marvis.api.schemas import TaskCompleteRequest, TaskRequest

router = APIRouter(tags=["tasks"])


@router.post("/api/v1/tasks")
async def create_task(request: TaskRequest) -> dict[str, Any]:
    """Queue a task for capability-matched agent execution."""
    orchestrator = deps.get_orchestrator()
    try:
        task = orchestrator.submit(request.capability, request.payload)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    await deps.get_ws_hub().broadcast({"type": "task_submitted", "task_id": task.task_id})
    return asdict(task)


@router.post("/api/v1/tasks/{task_id}/complete")
async def complete_task(task_id: str, request: TaskCompleteRequest) -> dict[str, Any]:
    """Mark a running task complete and trigger queue progression."""
    orchestrator = deps.get_orchestrator()
    if task_id not in orchestrator._tasks:
        raise HTTPException(status_code=404, detail="task not found")
    task = orchestrator.complete(task_id, request.result)
    await deps.get_ws_hub().broadcast({"type": "task_completed", "task_id": task.task_id})
    return asdict(task)


@router.get("/api/v1/tasks")
def list_tasks() -> list[dict[str, Any]]:
    """List all known orchestrated tasks, newest first. Needed for restored
    (including interrupted) tasks to be visible after a restart -- the
    AgentOrchestratorVisualizer otherwise only learns about tasks from live
    WebSocket events, and boot restore intentionally emits none."""
    return [asdict(task) for task in deps.get_orchestrator().list_tasks()]


@router.get("/api/v1/tasks/{task_id}")
def get_task(task_id: str) -> dict[str, Any]:
    """Fetch details for one orchestrated task."""
    orchestrator = deps.get_orchestrator()
    if task_id not in orchestrator._tasks:
        raise HTTPException(status_code=404, detail="task not found")
    return asdict(orchestrator.get(task_id))


@router.websocket("/ws/agents")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """Websocket endpoint for real-time task and reasoning event updates."""
    ws_hub = deps.get_ws_hub()
    await ws_hub.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_hub.disconnect(websocket)
