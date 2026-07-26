"""Persona CRUD, fork, beliefs, interactions, and competence routes.

Resolves `persona_store` via `marvis.main` (not `marvis.api.state`) at call
time -- see `marvis.api.deps` for why (mirrors sessions.py/source_lists.py)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

import marvis.main as main_module
from marvis.api.deps import _require_persona_store
from marvis.api.schemas import (
    CreatePersonaRequest,
    ForkPersonaRequest,
    SavePersonaBeliefRequest,
    UpdatePersonaRequest,
)

router = APIRouter()


@router.get("/api/v1/personas")
def list_personas(include_archived: bool = False) -> list[dict[str, Any]]:
    _require_persona_store()
    return main_module.persona_store.list_personas(include_archived=include_archived)


@router.post("/api/v1/personas")
def create_persona(request: CreatePersonaRequest) -> dict[str, Any]:
    _require_persona_store()
    return main_module.persona_store.create_persona(**request.model_dump())


@router.get("/api/v1/personas/{persona_id}")
def get_persona(persona_id: str) -> dict[str, Any]:
    _require_persona_store()
    persona = main_module.persona_store.get_persona(persona_id)
    if persona is None:
        raise HTTPException(status_code=404, detail="persona not found")
    return persona


@router.patch("/api/v1/personas/{persona_id}")
def update_persona(persona_id: str, request: UpdatePersonaRequest) -> dict[str, Any]:
    _require_persona_store()
    updated = main_module.persona_store.update_persona(
        persona_id, **request.model_dump(exclude_unset=True)
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="persona not found")
    return updated


@router.delete("/api/v1/personas/{persona_id}")
def delete_persona(persona_id: str) -> dict[str, Any]:
    _require_persona_store()
    main_module.persona_store.delete_persona(persona_id)
    return {"deleted": persona_id}


@router.post("/api/v1/personas/{persona_id}/fork")
def fork_persona(persona_id: str, request: ForkPersonaRequest) -> dict[str, Any]:
    _require_persona_store()
    try:
        return main_module.persona_store.fork_persona(persona_id, request.new_name)
    except ValueError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.get("/api/v1/personas/{persona_id}/interactions")
def list_persona_interactions(persona_id: str, limit: int = 50) -> list[dict[str, Any]]:
    _require_persona_store()
    return main_module.persona_store.list_interactions(persona_id, limit=limit)


@router.get("/api/v1/personas/{persona_id}/beliefs")
def get_persona_beliefs(persona_id: str) -> dict[str, Any]:
    _require_persona_store()
    return main_module.persona_store.load_beliefs(persona_id)


@router.post("/api/v1/personas/{persona_id}/beliefs")
def save_persona_belief(persona_id: str, request: SavePersonaBeliefRequest) -> dict[str, Any]:
    _require_persona_store()
    main_module.persona_store.save_belief(
        persona_id, request.key, request.value, request.confidence, request.source
    )
    return main_module.persona_store.load_beliefs(persona_id)


@router.get("/api/v1/personas/{persona_id}/competence")
def get_persona_competence(persona_id: str) -> list[dict[str, Any]]:
    _require_persona_store()
    return main_module.persona_store.competence(persona_id)


@router.post("/api/v1/personas/reload")
def reload_personas() -> dict[str, Any]:
    """Rebuild the AgentRegistry from the DB, no restart required."""
    from marvis.api.state import _build_registry

    _require_persona_store()
    registry = _build_registry(main_module.persona_store)
    main_module.orchestrator.registry = registry
    return {"reloaded": True, "agent_count": len(registry._agents)}
