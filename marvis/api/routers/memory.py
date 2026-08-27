"""Memory and user persona profile API router."""

from __future__ import annotations

from typing import Any, List, Optional
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from marvis.memory.engine import MemoryEngine
from marvis.memory.persona_manager import PersonaManager

router = APIRouter(prefix="/api/v1/memory", tags=["memory"])

_persona_manager: Optional[PersonaManager] = None
_memory_engine: Optional[MemoryEngine] = None


def get_persona_manager() -> PersonaManager:
    global _persona_manager
    if _persona_manager is None:
        _persona_manager = PersonaManager()
    return _persona_manager


def get_memory_engine() -> MemoryEngine:
    global _memory_engine
    if _memory_engine is None:
        _memory_engine = MemoryEngine()
    return _memory_engine


class LearningStyleUpdate(BaseModel):
    depth: str = Field(default="deep_analogies", description="Learning depth: deep_analogies, standard, concise")
    pace: str = Field(default="balanced", description="Learning pace: fast, balanced, deliberate")


class PersonaUpdateRequest(BaseModel):
    interests: Optional[List[str]] = Field(default=None, description="Updated list of user interests")
    learning_style: Optional[LearningStyleUpdate] = Field(default=None, description="Updated learning style parameters")
    analogies: Optional[dict[str, Any]] = Field(default=None, description="Custom analogy preferences")
    ocd_preferences: Optional[dict[str, Any]] = Field(default=None, description="OCD grounding preferences")


class MemoryRecordRequest(BaseModel):
    type: str = Field(default="semantic", description="Type of memory: 'semantic' or 'episodic'")
    # Semantic fields
    subject: Optional[str] = Field(default=None, description="Subject of semantic fact")
    fact: Optional[str] = Field(default=None, description="Factual statement")
    # Episodic fields
    event_type: Optional[str] = Field(default=None, description="Episodic event type")
    description: Optional[str] = Field(default=None, description="Description of episodic event")
    # Common
    tags: Optional[List[str]] = Field(default=None, description="Optional categorization tags")


@router.get("/persona")
def get_user_persona() -> dict[str, Any]:
    """Retrieve the current user persona profile and learning preferences."""
    mgr = get_persona_manager()
    return mgr.get_profile()


@router.post("/persona")
def update_user_persona(request: PersonaUpdateRequest) -> dict[str, Any]:
    """Update interests and learning style in the user persona."""
    mgr = get_persona_manager()
    if request.interests is not None:
        mgr.update_interests(request.interests)
    if request.learning_style is not None:
        mgr.set_learning_style(request.learning_style.depth, request.learning_style.pace)
    if request.analogies is not None or request.ocd_preferences is not None:
        profile = mgr.get_profile()
        if request.analogies is not None:
            profile["analogies"] = request.analogies
        if request.ocd_preferences is not None:
            profile["ocd_preferences"] = request.ocd_preferences
        mgr._save_profile(profile)
    return mgr.get_profile()


@router.get("/search")
def search_memory(q: str = Query(..., description="Query term to search across semantic memory")) -> List[dict[str, Any]]:
    """Search semantic memory entries by keyword/substring."""
    engine = get_memory_engine()
    return engine.search_semantic_memory(q)


@router.post("/record")
def record_memory(request: MemoryRecordRequest) -> dict[str, Any]:
    """Store an episodic event or semantic fact into persistent memory."""
    engine = get_memory_engine()
    record_type = request.type.lower().strip()

    if record_type == "episodic" or request.event_type is not None:
        event_type = request.event_type or "general"
        description = request.description or request.fact or ""
        if not description:
            raise HTTPException(status_code=400, detail="Description is required for episodic memory.")
        event_id = engine.record_episodic_event(
            event_type=event_type,
            description=description,
            tags=request.tags,
        )
        return {
            "status": "recorded",
            "type": "episodic",
            "event_id": event_id,
        }
    else:
        subject = request.subject or "general"
        fact = request.fact or request.description or ""
        if not fact:
            raise HTTPException(status_code=400, detail="Fact statement is required for semantic memory.")
        engine.store_semantic_fact(
            subject=subject,
            fact=fact,
            tags=request.tags,
        )
        return {
            "status": "recorded",
            "type": "semantic",
            "subject": subject,
        }
