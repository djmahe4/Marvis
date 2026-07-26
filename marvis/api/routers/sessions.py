"""Research session and cluster-board CRUD routes.

Resolves `session_store`/`cluster_store` via `marvis.main` (not
`marvis.api.state`) at call time -- see `marvis.api.deps` for why."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

import marvis.main as main_module
from marvis.api.deps import _require_cluster_store, _require_session_store
from marvis.api.schemas import (
    AddClusterMemberRequest,
    CreateClusterRequest,
    CreateSessionRequest,
    SaveSessionStepRequest,
    UpdateClusterRequest,
    UpdateSessionRequest,
)

router = APIRouter()


@router.post("/api/v1/research/sessions")
def create_research_session(request: CreateSessionRequest) -> dict[str, Any]:
    """Create a new named, resumable research session."""
    _require_session_store()
    return main_module.session_store.create_session(request.name, request.reasoning_config)


@router.get("/api/v1/research/sessions")
def list_research_sessions() -> list[dict[str, Any]]:
    """List saved research sessions as lightweight summaries (never the full
    step/scrape/analyze payloads -- use GET .../sessions/{id} for those)."""
    _require_session_store()
    return main_module.session_store.list_sessions()


@router.get("/api/v1/research/sessions/{session_id}")
def get_research_session(session_id: str) -> dict[str, Any]:
    """Load a full research session -- step order/results, custom aggregate
    result, scrape results, analyze result, reasoning config, and clusters --
    everything the Research tab needs to restore itself after a reload."""
    _require_session_store()
    session = main_module.session_store.load_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    return session


@router.put("/api/v1/research/sessions/{session_id}")
def update_research_session(session_id: str, request: UpdateSessionRequest) -> dict[str, Any]:
    """Partially update a session -- only fields provided in the request body
    are written."""
    _require_session_store()
    updated = main_module.session_store.update_session(
        session_id, **request.model_dump(exclude_unset=True)
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="session not found")
    return updated


@router.delete("/api/v1/research/sessions/{session_id}")
def delete_research_session(session_id: str) -> dict[str, Any]:
    """Delete a session and cascade-delete its steps and clusters."""
    _require_session_store()
    main_module.session_store.delete_session(session_id)
    return {"deleted": session_id}


@router.post("/api/v1/research/sessions/{session_id}/steps")
def save_research_session_step(session_id: str, request: SaveSessionStepRequest) -> dict[str, Any]:
    """Durably record one curated-pipeline (or custom) step's result under a
    session, upserting in place if that source_label was already run."""
    _require_session_store()
    existing = main_module.session_store.load_session(session_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="session not found")
    step_index = (
        existing["step_order"].index(request.source_label)
        if request.source_label in existing["step_order"]
        else len(existing["step_order"])
    )
    main_module.session_store.save_step(session_id, request.source_label, step_index, request.result)
    updated = main_module.session_store.load_session(session_id)
    return {"step_order": updated["step_order"], "step_index": step_index}


@router.delete("/api/v1/research/sessions/{session_id}/steps/{source_label:path}")
def delete_research_session_step(session_id: str, source_label: str) -> dict[str, Any]:
    """Remove one step from a session (e.g. to re-run it from scratch)."""
    _require_session_store()
    main_module.session_store.delete_step(session_id, source_label)
    updated = main_module.session_store.load_session(session_id)
    if updated is None:
        raise HTTPException(status_code=404, detail="session not found")
    return {"step_order": updated["step_order"]}


@router.get("/api/v1/research/sessions/{session_id}/clusters")
def list_session_clusters(session_id: str) -> list[dict[str, Any]]:
    """List the cluster board for one session."""
    _require_cluster_store()
    return main_module.cluster_store.list_clusters(session_id)


@router.post("/api/v1/research/sessions/{session_id}/clusters")
def create_session_cluster(session_id: str, request: CreateClusterRequest) -> dict[str, Any]:
    """Create a new named cluster on a session's drag-and-drop board."""
    _require_cluster_store()
    created = main_module.cluster_store.create_cluster(session_id, request.name, request.color, request.position)
    if created is None:
        raise HTTPException(status_code=404, detail="session not found")
    return created


@router.patch("/api/v1/research/clusters/{cluster_id}")
def update_cluster(cluster_id: str, request: UpdateClusterRequest) -> dict[str, Any]:
    """Rename/recolor/reorder a cluster."""
    _require_cluster_store()
    updated = main_module.cluster_store.rename_cluster(cluster_id, request.name, request.color, request.position)
    if updated is None:
        raise HTTPException(status_code=404, detail="cluster not found")
    return updated


@router.delete("/api/v1/research/clusters/{cluster_id}")
def delete_cluster(cluster_id: str) -> dict[str, Any]:
    """Delete a cluster and its memberships."""
    _require_cluster_store()
    main_module.cluster_store.delete_cluster(cluster_id)
    return {"deleted": cluster_id}


@router.post("/api/v1/research/clusters/{cluster_id}/members")
def add_cluster_member(cluster_id: str, request: AddClusterMemberRequest) -> dict[str, Any]:
    """Assign a source (URL or domain) to a cluster -- this is what a
    drag-and-drop onto a cluster column calls. If `from_cluster_id` is set,
    the move happens atomically in one request instead of a delete-then-add
    pair that could half-fail and lose the item."""
    _require_cluster_store()
    if request.from_cluster_id:
        updated = main_module.cluster_store.move_member(
            request.from_cluster_id, cluster_id, request.item_value, request.item_kind
        )
    else:
        updated = main_module.cluster_store.add_member(
            cluster_id, request.item_value, request.item_kind, request.note
        )
    if updated is None:
        raise HTTPException(status_code=404, detail="cluster not found")
    return updated


@router.delete("/api/v1/research/clusters/{cluster_id}/members")
def remove_cluster_member(cluster_id: str, item_value: str) -> dict[str, Any]:
    """Remove a source from a cluster -- what dropping it back on Unassigned calls."""
    _require_cluster_store()
    updated = main_module.cluster_store.remove_member(cluster_id, item_value)
    if updated is None:
        raise HTTPException(status_code=404, detail="cluster not found")
    return updated
