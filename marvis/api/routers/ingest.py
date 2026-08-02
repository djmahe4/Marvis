"""Universal ingest surface: text pastes, URLs, and uploaded files/images.

Resolves `ingest_store`/`source_list_store` via `marvis.main` (not
`marvis.api.state`) at call time -- see `marvis.api.deps` for why (mirrors
sessions.py)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

import marvis.main as main_module
from marvis.api.deps import _require_circuit_store, _require_ingest_store, _require_source_list_store
from marvis.api.schemas import IngestDispatchRequest

router = APIRouter()


@router.post("/api/v1/ingest")
async def create_ingest_item(
    kind: str = Form(...),
    text: str | None = Form(None),
    url: str | None = Form(None),
    title: str | None = Form(None),
    session_id: str | None = Form(None),
    file: UploadFile | None = File(None),
) -> dict[str, Any]:
    """Bring anything in: a text paste, a URL, or an uploaded file (kind='image')."""
    _require_ingest_store()
    store = main_module.ingest_store

    if kind == "image":
        if file is None:
            raise HTTPException(status_code=400, detail="file is required for kind='image'")
        content = await file.read()
        return store.save_image(
            filename=file.filename or "upload",
            content=content,
            mime_type=file.content_type or "application/octet-stream",
            title=title,
            session_id=session_id,
        )
    if kind == "url":
        if not url:
            raise HTTPException(status_code=400, detail="url is required for kind='url'")
        return store.save_url(url, title=title, session_id=session_id)
    if kind == "text":
        if not text:
            raise HTTPException(status_code=400, detail="text is required for kind='text'")
        return store.save_text(text, title=title, session_id=session_id)

    raise HTTPException(status_code=400, detail=f"Unknown kind: {kind}")


@router.get("/api/v1/ingest")
def list_ingest_items(
    session_id: str | None = None, kind: str | None = None, limit: int = 100
) -> list[dict[str, Any]]:
    """List ingest items, most recent first."""
    _require_ingest_store()
    return main_module.ingest_store.list_items(session_id=session_id, kind=kind, limit=limit)


@router.get("/api/v1/ingest/{ingest_id}")
def get_ingest_item(ingest_id: str) -> dict[str, Any]:
    """Load a single ingest item."""
    _require_ingest_store()
    item = main_module.ingest_store.get_item(ingest_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ingest item not found")
    return item


@router.get("/api/v1/ingest/{ingest_id}/file")
def get_ingest_item_file(ingest_id: str) -> FileResponse:
    """Serve an uploaded file's bytes. `IngestStore.absolute_path` already
    resolves and validates the path stays under DATA_DIR."""
    _require_ingest_store()
    store = main_module.ingest_store
    item = store.get_item(ingest_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ingest item not found")
    path = store.absolute_path(item)
    if path is None or not path.exists():
        raise HTTPException(status_code=404, detail="no file for this ingest item")
    return FileResponse(path, media_type=item.get("mime_type") or None)


@router.delete("/api/v1/ingest/{ingest_id}")
def delete_ingest_item(ingest_id: str) -> dict[str, Any]:
    """Delete an ingest item's row and, if present, its file."""
    _require_ingest_store()
    main_module.ingest_store.delete_item(ingest_id)
    return {"deleted": ingest_id}


@router.post("/api/v1/ingest/{ingest_id}/dispatch")
async def dispatch_ingest_item(ingest_id: str, request: IngestDispatchRequest) -> dict[str, Any]:
    """Send an ingest item onward: analyze it via the task orchestrator, add
    its URL to a source list, or (placeholder) seed a circuit from it.

    Must be `async def`: `orchestrator.submit()` -> `_schedule()` calls
    `asyncio.get_running_loop()` to actually launch the task's background
    coroutine. A sync `def` route runs in FastAPI's worker thread pool,
    which has no running event loop -- `_schedule()` would then silently
    swallow the RuntimeError, leaving the task's status stuck at RUNNING
    forever with nothing ever executing it (see analyze_research in
    research.py and create_task in tasks.py for the same requirement)."""
    _require_ingest_store()
    item = main_module.ingest_store.get_item(ingest_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ingest item not found")

    if request.action == "analyze":
        orchestrator = main_module.orchestrator
        prompt = request.topic or item.get("body") or item.get("url") or item.get("title") or "Analyze this ingest item"
        try:
            task = orchestrator.submit("research", {"prompt": prompt})
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        return {"task_id": task.task_id, "status": task.status}

    if request.action == "add_to_list":
        _require_source_list_store()
        if not item.get("url"):
            raise HTTPException(status_code=400, detail="ingest item has no url to add")
        if not request.list_id:
            raise HTTPException(status_code=400, detail="list_id is required for add_to_list")
        updated = main_module.source_list_store.add_entry(request.list_id, item["url"])
        if updated is None:
            raise HTTPException(status_code=404, detail="source list not found")
        return updated

    if request.action == "seed_circuit":
        _require_circuit_store()
        name = item.get("title") or item.get("url") or f"Circuit from ingest {ingest_id}"
        description = item.get("body") or item.get("url")
        return main_module.circuit_store.create_circuit(
            name=f"Ingest: {name}"[:120],
            description=description,
            qubit_count=1,
            gates=[{"gate": "H", "qubit": 0, "column": 0}],
            bindings={},
        )

    raise HTTPException(status_code=400, detail=f"Unknown action: {request.action}")
