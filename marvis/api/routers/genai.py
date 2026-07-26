"""
Google genai RPD Tracker
"""

from __future__ import annotations


from fastapi import APIRouter
from marvis.api.state import genai_client

router = APIRouter()

@router.get("/api/v1/genai/rpd/{model_id}")
def get_rpd(model_id: str) -> dict:
    """Get the RPD current usage and daily capacity limit for a given model ID."""
    current = genai_client.current_rpd(model_id) if genai_client else 0
    limit = (
        genai_client.rate_limiter.rpd_limits.get(model_id, 1500)
        if genai_client and genai_client.rate_limiter
        else 1500
    )
    return {"current": current, "limit": limit}

@router.get("/api/v1/genai/rpm/{model_id}")
def get_rpm(model_id: str) -> int:
    """Get the current RPM (requests per minute) usage for a given model ID."""
    return genai_client.current_rpm(model_id) if genai_client else 0

@router.get("/api/v1/genai/tpm/{model_id}")
def get_tpm(model_id: str) -> int:
    """Get the current TPM (tokens per minute) usage for a given model ID."""
    return genai_client.current_tpm(model_id) if genai_client else 0

@router.get("/api/v1/genai/compression/{model_id}")
def get_compression_stats(model_id: str) -> dict:
    """Cumulative PQDC compression telemetry for a given model ID: how many
    times TPM/persona-triggered compression fired and the resulting ratios."""
    if not genai_client:
        return {"count": 0, "avg_ratio": 1.0, "last_ratio": 1.0}
    return genai_client.compression_stats(model_id)

@router.get("/api/v1/genai/list_models")
def list_models() -> list[str]:
    """List all initialized models."""
    return genai_client.list_models() if genai_client else []