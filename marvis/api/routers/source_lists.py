"""User-owned research source list CRUD routes.

Resolves `source_list_store` via `marvis.main` (not `marvis.api.state`) at
call time -- see `marvis.api.deps` for why (mirrors sessions.py)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

import marvis.main as main_module
from marvis.api.deps import _require_source_list_store
from marvis.api.schemas import (
    AddSourceListEntryRequest,
    CreateSourceListRequest,
    ForkSourceListRequest,
    RemoveSourceListEntryRequest,
    UpdateSourceListEntryRequest,
    UpdateSourceListRequest,
)

router = APIRouter()


@router.get("/api/v1/source-lists")
def list_source_lists(include_seeds: bool = True) -> list[dict[str, Any]]:
    """List all source lists, including seed lists by default."""
    _require_source_list_store()
    return main_module.source_list_store.list_lists(include_seeds=include_seeds)


@router.post("/api/v1/source-lists")
def create_source_list(request: CreateSourceListRequest) -> dict[str, Any]:
    """Create a new user-owned source list."""
    _require_source_list_store()
    return main_module.source_list_store.create_list(
        request.label, request.description, request.position
    )


@router.get("/api/v1/source-lists/{list_id}")
def get_source_list(list_id: str) -> dict[str, Any]:
    """Load a single source list, including its URL entries."""
    _require_source_list_store()
    result = main_module.source_list_store.get_list(list_id)
    if result is None:
        raise HTTPException(status_code=404, detail="source list not found")
    return result


@router.patch("/api/v1/source-lists/{list_id}")
def update_source_list(list_id: str, request: UpdateSourceListRequest) -> dict[str, Any]:
    """Rename/re-describe/reorder a source list."""
    _require_source_list_store()
    updated = main_module.source_list_store.update_list(
        list_id, **request.model_dump(exclude_unset=True)
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="source list not found")
    return updated


@router.delete("/api/v1/source-lists/{list_id}")
def delete_source_list(list_id: str) -> dict[str, Any]:
    """Delete a source list. Refuses (409) to delete a seed list -- fork it instead."""
    _require_source_list_store()
    try:
        main_module.source_list_store.delete_list(list_id)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    return {"deleted": list_id}


@router.post("/api/v1/source-lists/{list_id}/fork")
def fork_source_list(list_id: str, request: ForkSourceListRequest) -> dict[str, Any]:
    """Adopt a seed list (or any list) into a new editable copy."""
    _require_source_list_store()
    try:
        return main_module.source_list_store.fork_list(list_id, request.new_label)
    except ValueError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.post("/api/v1/source-lists/{list_id}/entries")
def add_source_list_entry(list_id: str, request: AddSourceListEntryRequest) -> dict[str, Any]:
    """Add (or upsert) a URL entry on a source list."""
    _require_source_list_store()
    updated = main_module.source_list_store.add_entry(
        list_id, request.url, request.note, request.position, request.enabled
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="source list not found")
    return updated


@router.patch("/api/v1/source-lists/{list_id}/entries")
def update_source_list_entry(list_id: str, request: UpdateSourceListEntryRequest) -> dict[str, Any]:
    """Edit an existing URL entry's note/position/enabled flag."""
    _require_source_list_store()
    fields = request.model_dump(exclude_unset=True, exclude={"url"})
    updated = main_module.source_list_store.update_entry(list_id, request.url, **fields)
    if updated is None:
        raise HTTPException(status_code=404, detail="source list not found")
    return updated


@router.delete("/api/v1/source-lists/{list_id}/entries")
def remove_source_list_entry(list_id: str, request: RemoveSourceListEntryRequest) -> dict[str, Any]:
    """Remove a URL entry from a source list."""
    _require_source_list_store()
    updated = main_module.source_list_store.remove_entry(list_id, request.url)
    if updated is None:
        raise HTTPException(status_code=404, detail="source list not found")
    return updated
