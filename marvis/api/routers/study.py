"""Study surface routes -- spaced repetition (SM-2), Eisenhower priorities,
and Pomodoro focus sessions. Minimal, stub-phase routes: no frontend calls
these yet (see Part 5 / Part 7 phase 6 of the workspace-restructure plan).

Resolves `study_store` via `marvis.main` (not `marvis.api.state`) at call
time -- see `marvis.api.deps` for why (mirrors sessions.py / source_lists.py).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

import marvis.main as main_module
from marvis.api.deps import _require_study_store
from marvis.api.schemas import (
    CreateFocusSessionRequest,
    CreatePriorityRequest,
    CreateReviewItemRequest,
    EndFocusSessionRequest,
    GradeReviewItemRequest,
)
from marvis.study.scheduler import next_due, quadrant, sm2

router = APIRouter()


# --- reviews (spaced repetition) ---


@router.get("/api/v1/study/reviews")
def list_reviews(subject_kind: str | None = None, due_before: str | None = None) -> list[dict[str, Any]]:
    """List review items, optionally filtered by subject_kind and/or due date."""
    _require_study_store()
    return main_module.study_store.list_review_items(subject_kind=subject_kind, due_before=due_before)


@router.post("/api/v1/study/reviews")
def create_review(request: CreateReviewItemRequest) -> dict[str, Any]:
    """Create a review item for a subject (persona|concept|source|ingest|cluster)."""
    _require_study_store()
    return main_module.study_store.create_review_item(
        request.subject_kind, request.subject_ref, request.title, request.notes
    )


@router.post("/api/v1/study/reviews/{item_id}/grade")
def grade_review(item_id: str, request: GradeReviewItemRequest) -> dict[str, Any]:
    """Grade a review item 0..5, run SM-2 to update scheduling fields, and
    log a review_event."""
    _require_study_store()
    if not (0 <= request.grade <= 5):
        raise HTTPException(status_code=422, detail="grade must be between 0 and 5")

    item = main_module.study_store.get_review_item(item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="review item not found")

    new_ease, new_interval, new_reps = sm2(
        ease_factor=item["ease_factor"],
        interval_days=item["interval_days"],
        repetitions=item["repetitions"],
        grade=request.grade,
    )
    due_at = next_due(datetime.now(timezone.utc), new_interval).isoformat()

    updated = main_module.study_store.update_review_item(
        item_id,
        ease_factor=new_ease,
        interval_days=new_interval,
        repetitions=new_reps,
        due_at=due_at,
        last_grade=request.grade,
    )
    main_module.study_store.record_review_event(item_id, request.grade, new_interval)
    return updated


# --- priorities (Eisenhower) ---


@router.get("/api/v1/study/priorities")
def list_priorities(done: bool | None = None) -> list[dict[str, Any]]:
    """List priority items, each with a computed Eisenhower quadrant."""
    _require_study_store()
    items = main_module.study_store.list_priorities(done=done)
    for item in items:
        item["quadrant"] = quadrant(bool(item["urgent"]), bool(item["important"]))
    return items


@router.post("/api/v1/study/priorities")
def create_priority(request: CreatePriorityRequest) -> dict[str, Any]:
    """Create an Eisenhower-matrix priority item."""
    _require_study_store()
    item = main_module.study_store.create_priority(
        request.subject_kind, request.subject_ref, request.urgent, request.important, request.position
    )
    item["quadrant"] = quadrant(bool(item["urgent"]), bool(item["important"]))
    return item


# --- focus sessions (Pomodoro) ---


@router.get("/api/v1/study/focus")
def list_focus_sessions(subject_ref: str | None = None) -> list[dict[str, Any]]:
    """List Pomodoro focus sessions."""
    _require_study_store()
    return main_module.study_store.list_focus_sessions(subject_ref=subject_ref)


@router.post("/api/v1/study/focus")
def start_focus_session(request: CreateFocusSessionRequest) -> dict[str, Any]:
    """Start a Pomodoro focus session."""
    _require_study_store()
    return main_module.study_store.start_focus(
        request.planned_minutes, request.subject_kind, request.subject_ref
    )


@router.post("/api/v1/study/focus/{focus_id}/end")
def end_focus_session(focus_id: str, request: EndFocusSessionRequest) -> dict[str, Any]:
    """End a Pomodoro focus session."""
    _require_study_store()
    updated = main_module.study_store.end_focus(focus_id, request.completed, request.interruptions)
    if updated is None:
        raise HTTPException(status_code=404, detail="focus session not found")
    return updated
