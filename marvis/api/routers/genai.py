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
    """Get the RPM (Reasoning Process Metrics) for a given model ID."""
    rpm_data = genai_client.current_rpm(model_id)  # Assuming genai_client has a method to get RPM
    return rpm_data

@router.get("/api/v1/genai/tpm/{model_id}")
def get_tpm(model_id: str) -> int:
    """Get the TPM (Tokens Per Minute) for a given model ID."""
    tpm_data = genai_client.current_tpm(model_id)  # Assuming genai_client has a method to get TPM
    return tpm_data

@router.get("/api/v1/genai/list_models")
def list_models() -> list[str]:
    """List all initialized models."""
    models = genai_client.list_models()  # Assuming genai_client has a method to list models
    return models