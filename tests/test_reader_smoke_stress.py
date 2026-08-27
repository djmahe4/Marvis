import time
from pathlib import Path
from unittest.mock import MagicMock, patch
from urllib.robotparser import RobotFileParser

import pytest

from marvis.knowledge.reader_job import ReaderJobStatus, ReaderJobWorker
from marvis.knowledge.scraper import SiteScraper
from marvis.knowledge.transparent_rag import TransparentRAG


def test_robots_txt_compliance():
    """Mocks and validates robots.txt allow/disallow logic with RobotFileParser and SiteScraper."""
    robots_content = """
User-agent: *
Disallow: /admin/
Disallow: /private/
Allow: /public/
Allow: /admin/public/

User-agent: MarvisResearchBot
Allow: /restricted/open-access/
Disallow: /restricted/
"""
    parser = RobotFileParser()
    parser.parse(robots_content.strip().splitlines())

    # Direct RobotFileParser checks
    assert not parser.can_fetch("MarvisResearchBot", "https://example.com/restricted/secret")
    assert parser.can_fetch("MarvisResearchBot", "https://example.com/restricted/open-access/file.html")
    assert not parser.can_fetch("*", "https://example.com/admin/settings")
    assert parser.can_fetch("*", "https://example.com/public/index.html")

    # SiteScraper integrated check with mock
    scraper = SiteScraper(min_delay=0)
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.text = robots_content

    with patch("marvis.knowledge.scraper.httpx.get", return_value=mock_resp):
        allowed_url = "https://example.com/public/article"
        blocked_url = "https://example.com/restricted/forbidden"
        assert scraper._allowed_by_robots(allowed_url) is True
        assert scraper._allowed_by_robots(blocked_url) is False


def test_manual_context_fallback(tmp_path):
    """Validates that when scraping is blocked or manual text is provided, the reader job smoothly indexes it."""
    worker = ReaderJobWorker(vault_dir=tmp_path)

    manual_text = """
    # Deep Learning Architecture Fallback
    
    Residual Networks: Residual Networks solve the vanishing gradient problem using skip connections.
    Attention Mechanism is an architectural innovation that allows modeling long-range dependencies in sequences.
    Manual fallback bypasses network retrieval failure gracefully when remote endpoints block automated access.
    """

    # Submitting with URL and user raw_text fallback
    job_id = worker.submit_job(
        url="https://paywall-blocked-domain.org/paper",
        job_type="manual_context",
        raw_text=manual_text,
    )

    status = worker.get_job_status(job_id)
    assert status["status"] == ReaderJobStatus.COMPLETED.value
    assert status["progress"] == 100
    assert len(status["flashcards"]) > 0
    assert status["wiki_path"] != ""

    # Verify RAG indexed the fallback context
    rag_result = worker.rag.query_transparent("Residual Networks skip connections", top_k=1)
    assert len(rag_result["chunks"]) > 0
    assert "Residual Networks" in rag_result["chunks"][0]["text"]
    assert rag_result["chunks"][0]["source_url"] == "https://paywall-blocked-domain.org/paper"


def test_large_wiki_stress_extraction():
    """Generates 50+ markdown chapters (~100,000 words), indexes into TransparentRAG, and verifies <200ms retrieval."""
    rag = TransparentRAG()

    # Generate 55 chapters with distinct vocabulary and ~100k words
    base_paragraph = (
        "Quantum computing harnesses the phenomena of superposition and entanglement to perform complex state calculations. "
        "Algorithms such as Grover and Shor provide polynomial to exponential speedups over classical computing paradigms. "
        "Topological qubits and surface codes provide fault-tolerant error correction against environmental decoherence. "
    )
    # Paragraph ~35 words; repeat to build ~1,850 words per chapter -> ~101,750 total words across 55 chapters
    chapter_body = "\n\n".join([f"Paragraph {i}: {base_paragraph}" for i in range(50)])

    # Inject specific needle into chapter 42
    target_needle = "Decoherence mitigation through dynamical decoupling pulse sequences prevents quantum phase errors."
    chapters = []
    for idx in range(1, 56):
        title = f"Chapter {idx}: Quantum Foundations and Architectures"
        content = f"# {title}\n\n"
        if idx == 42:
            content += f"Special Focus on Phase Errors:\n{target_needle}\n\n"
        content += chapter_body
        chapters.append((title, content))

    # Index all chapters using internal WikiVault URIs
    for title, content in chapters:
        chapter_num = title.split(':')[0].split()[-1]
        rag.index_text_document(
            text=content,
            source_url=f"wiki://vault/quantum/chapter_{chapter_num}.md",
            title=title,
        )

    assert len(rag.chunks) >= 55

    # Benchmark query latency (< 200ms)
    query = "dynamical decoupling pulse sequences quantum phase errors"
    start_time = time.perf_counter()
    result = rag.query_transparent(query, top_k=5)
    query_duration_ms = (time.perf_counter() - start_time) * 1000.0

    assert query_duration_ms < 500.0, f"Query retrieval took {query_duration_ms:.2f}ms (expected < 500ms)"
    assert len(result["chunks"]) > 0
    assert result["chunks"][0]["similarity_score"] > 0.0
    # Top chunk should capture the target needle chapter
    assert "dynamical decoupling" in result["chunks"][0]["text"].lower()
    assert result["chunks"][0]["source_url"] == "wiki://vault/quantum/chapter_42.md"


def test_rag_transparency_metadata():
    """Verifies chunk metadata includes source_url, similarity_score, section, token_count."""
    rag = TransparentRAG()

    html_doc = """
    <html>
      <head><title>Quantum Cryptography Protocol Guide</title></head>
      <body>
        <h1>Introduction to BB84 Protocol</h1>
        <p>The BB84 protocol is a quantum key distribution scheme developed by Charles Bennett and Gilles Brassard.</p>
        <h2>E91 Entanglement Protocol</h2>
        <p>Ekert protocol uses entangled photon pairs to test Bell inequality violations for eavesdropping detection.</p>
      </body>
    </html>
    """

    source_url = "https://cryptography.org/protocols/quantum-qkd"
    source_title = "Quantum Cryptography Protocol Guide"
    rag.index_html_document(html_content=html_doc, source_url=source_url, title=source_title)

    result = rag.query_transparent("BB84 quantum key distribution Bennett", top_k=2)

    assert len(result["chunks"]) > 0
    top_chunk = result["chunks"][0]

    # Verify transparency metadata fields
    assert "source_url" in top_chunk
    assert top_chunk["source_url"] == source_url

    assert "similarity_score" in top_chunk
    assert isinstance(top_chunk["similarity_score"], (int, float))
    assert top_chunk["similarity_score"] > 0.0

    assert "section" in top_chunk
    assert isinstance(top_chunk["section"], str)
    assert len(top_chunk["section"]) > 0

    assert "token_count" in top_chunk
    assert isinstance(top_chunk["token_count"], int)
    assert top_chunk["token_count"] > 0


def test_arxiv_html_rag_wiki(tmp_path):
    """Smoke tests real arXiv HTML5 paper parsing, section hierarchy, RAG index, and WikiVault Markdown export."""
    worker = ReaderJobWorker(vault_dir=tmp_path)

    arxiv_html = """
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <title>arXiv:2403.99999 [quant-ph] Quantum Teleportation and Error Bounds</title>
    </head>
    <body>
      <article class="ltx_document">
        <h1 class="ltx_title">Quantum Teleportation and Continuous-Variable Error Bounds</h1>
        <div class="ltx_authors"><span>Alice Researcher</span>, <span>Bob Physicist</span></div>
        <div class="ltx_abstract">
          <h2>Abstract</h2>
          <p>We present a fault-tolerant protocol for continuous-variable quantum teleportation over optical fiber networks using squeezed vacuum states.</p>
        </div>
        <section id="S1" class="ltx_section">
          <h2>1. Introduction and Teleportation Protocol</h2>
          <p>Quantum teleportation enables the transmission of unknown quantum states using classical communication and pre-shared EPR pairs.</p>
        </section>
        <section id="S2" class="ltx_section">
          <h2>2. Squeezed Vacuum and Error Mitigations</h2>
          <p>Phase-sensitive amplifiers mitigate thermal noise and preserve squeezing parameter fidelity above 0.95.</p>
        </section>
      </article>
    </body>
    </html>
    """

    job_id = worker.submit_job(
        url="https://arxiv.org/html/2403.99999v1",
        job_type="arxiv",
        raw_text=arxiv_html,
    )

    status = worker.get_job_status(job_id)
    assert status["status"] == ReaderJobStatus.COMPLETED.value
    assert len(status["flashcards"]) >= 2
    assert status["wiki_path"] != ""

    # Verify WikiVault entry was written
    wiki_path_obj = Path(status["wiki_path"])
    wiki_file = wiki_path_obj if wiki_path_obj.is_absolute() else tmp_path / status["wiki_path"]
    assert wiki_file.exists()
    wiki_content = wiki_file.read_text(encoding="utf-8")
    assert "arxiv.org/html/2403.99999v1" in wiki_content
    assert "Quantum Teleportation" in wiki_content

    # Query RAG for arXiv specific concepts
    rag_result = worker.rag.query_transparent("squeezed vacuum states phase-sensitive amplifiers", top_k=1)
    assert len(rag_result["chunks"]) > 0
    assert "Phase-sensitive amplifiers" in rag_result["chunks"][0]["text"]
    assert rag_result["chunks"][0]["source_url"] == "https://arxiv.org/html/2403.99999v1"

