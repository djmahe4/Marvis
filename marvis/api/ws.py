"""WebSocket hub and task-status broadcast callback.

Deliberately imports nothing from `marvis.api.state` (or any router) so the
import graph stays acyclic: routers -> state -> ws.
"""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from fastapi import WebSocket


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


ws_hub = WebSocketHub()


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
