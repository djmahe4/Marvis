"""Wellness and cognitive grounding API router."""

from __future__ import annotations

import logging
from typing import Any, List, Optional
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

logger = logging.getLogger("marvis.wellness")
router = APIRouter(prefix="/api/v1/wellness", tags=["wellness"])

GROUNDING_TECHNIQUES = {
    "five_senses": {
        "title": "5-4-3-2-1 Grounding Technique",
        "description": "Engage all five senses to anchor your focus in the present physical environment.",
        "steps": [
            "Acknowledge 5 things you can SEE around you.",
            "Acknowledge 4 things you can TOUCH or feel physically.",
            "Acknowledge 3 things you can HEAR.",
            "Acknowledge 2 things you can SMELL.",
            "Acknowledge 1 thing you can TASTE.",
        ],
    },
    "box_breathing": {
        "title": "Box Breathing (4x4x4x4)",
        "description": "Regulate autonomic nervous system arousal through structured breath cycles.",
        "steps": [
            "Inhale slowly through your nose for 4 seconds.",
            "Hold your breath with full lungs for 4 seconds.",
            "Exhale smoothly through your mouth for 4 seconds.",
            "Hold your breath empty for 4 seconds.",
            "Repeat cycle 4 times.",
        ],
    },
    "cbt_reframe": {
        "title": "CBT Cognitive Reframing",
        "description": "Identify cognitive distortions, test evidence, and formulate balanced alternative thoughts.",
        "steps": [
            "Identify the automatic catastrophic or repetitive thought.",
            "List objective factual evidence supporting the thought.",
            "List objective factual evidence contradicting the thought.",
            "Synthesize a nuanced, balanced reframe focusing on actionable agency.",
        ],
    },
}

_TRIGGER_LOGS: List[dict[str, Any]] = []


class PatternCheckRequest(BaseModel):
    queries: List[str] = Field(default_factory=list, description="List of recent search/prompt queries")


class LogTriggerRequest(BaseModel):
    trigger: str = Field(..., description="Trigger description or observation")
    severity: int = Field(default=1, ge=1, le=10, description="Severity scale 1 to 10")
    notes: Optional[str] = Field(default=None, description="Optional contextual notes")


@router.get("/grounding")
def get_grounding_technique(
    technique: str = Query("five_senses", description="Grounding technique: five_senses, box_breathing, or cbt_reframe")
) -> dict[str, Any]:
    """Retrieve structured steps for clinical grounding techniques."""
    tech_key = technique.lower().strip()
    if tech_key not in GROUNDING_TECHNIQUES:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown technique '{technique}'. Supported: {list(GROUNDING_TECHNIQUES.keys())}",
        )
    return {
        "technique": tech_key,
        **GROUNDING_TECHNIQUES[tech_key],
    }


@router.post("/pattern-check")
def check_reassurance_patterns(request: PatternCheckRequest) -> dict[str, Any]:
    """Analyze query sequences to detect repetitive loops, reassurance seeking, or cognitive fixations."""
    queries = [q.strip() for q in request.queries if q.strip()]
    if len(queries) < 2:
        return {
            "is_loop": False,
            "advice": "Insufficient query volume to detect pattern looping.",
        }

    # Similarity and token overlap heuristic
    lowered = [q.lower() for q in queries]
    exact_repeats = len(lowered) - len(set(lowered))
    
    # Token jaccard between consecutive queries
    consecutive_overlaps = 0
    for i in range(len(lowered) - 1):
        tokens_a = set(lowered[i].split())
        tokens_b = set(lowered[i + 1].split())
        if tokens_a and tokens_b:
            jaccard = len(tokens_a & tokens_b) / len(tokens_a | tokens_b)
            if jaccard >= 0.5:
                consecutive_overlaps += 1

    is_loop = exact_repeats >= 1 or consecutive_overlaps >= 2 or (len(queries) >= 3 and consecutive_overlaps >= 1)

    if is_loop:
        advice = (
            "Detected repetitive query loop or reassurance-seeking cycle. "
            "Consider pausing research, applying the 5-4-3-2-1 grounding technique or box breathing, "
            "and reframing the core question before continuing."
        )
    else:
        advice = "Query flow appears progressive and exploratory."

    return {
        "is_loop": is_loop,
        "advice": advice,
    }


@router.post("/log-trigger")
def log_trigger(request: LogTriggerRequest) -> dict[str, Any]:
    """Log an emotional or cognitive trigger with severity rating."""
    entry = {
        "trigger": request.trigger,
        "severity": request.severity,
        "notes": request.notes,
    }
    _TRIGGER_LOGS.append(entry)
    logger.info("Wellness trigger logged: severity=%d, trigger=%s", request.severity, request.trigger)
    return {
        "status": "logged",
        "entry": entry,
        "total_logged": len(_TRIGGER_LOGS),
    }
