"""Document reader and asynchronous processing job API router."""

from __future__ import annotations

from typing import Any, List, Optional
from fastapi import APIRouter
from pydantic import BaseModel, Field

from marvis.knowledge.reader_job import ReaderJobWorker

router = APIRouter(prefix="/api/v1/reader", tags=["reader"])

_reader_worker: Optional[ReaderJobWorker] = None


def get_reader_worker() -> ReaderJobWorker:
    global _reader_worker
    if _reader_worker is None:
        _reader_worker = ReaderJobWorker()
    return _reader_worker


class ReaderDeployRequest(BaseModel):
    url: str = Field(default="", description="URL of the web document to parse")
    job_type: str = Field(default="blog", description="Type of document (e.g. blog, paper, manual)")
    raw_text: Optional[str] = Field(default=None, description="Direct text input if no URL provided")


class ReaderJobResponse(BaseModel):
    job_id: str
    title: str = ""
    url: str = ""
    job_type: str = "blog"
    status: str
    progress: int = 0
    summary: str = ""
    flashcards: List[dict[str, Any]] = Field(default_factory=list)
    wiki_path: str = ""
    created_at: str = ""
    error: Optional[str] = None


@router.post("/deploy")
def deploy_reader_job(request: ReaderDeployRequest) -> dict[str, str]:
    """Deploy an asynchronous reading, summarization, and flashcard extraction job."""
    worker = get_reader_worker()
    job_id = worker.submit_job(
        url=request.url,
        job_type=request.job_type,
        raw_text=request.raw_text,
    )
    status_info = worker.get_job_status(job_id)
    return {
        "job_id": job_id,
        "status": status_info.get("status", "pending"),
    }


@router.get("/jobs", response_model=List[ReaderJobResponse])
def list_reader_jobs() -> list[dict[str, Any]]:
    """Retrieve all submitted and indexed reader jobs."""
    worker = get_reader_worker()
    return worker.list_jobs()


@router.get("/jobs/{job_id}", response_model=ReaderJobResponse)
def get_reader_job(job_id: str) -> dict[str, Any]:
    """Retrieve the current processing status and results of a reader job."""
    worker = get_reader_worker()
    return worker.get_job_status(job_id)

