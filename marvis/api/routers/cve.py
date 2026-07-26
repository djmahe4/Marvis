"""CVE lookup and context-extraction routes."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

from marvis.api import deps

router = APIRouter(prefix="/api/v1/cve", tags=["cve"])


@router.get("/{cve_id}")
def get_cve(cve_id: str) -> dict[str, Any]:
    try:
        return deps.get_cve_fetcher().fetch_cve(cve_id)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/{cve_id}/context")
def get_cve_context(cve_id: str) -> dict[str, Any]:
    try:
        return deps.get_cve_extractor().extract_context(cve_id)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))
