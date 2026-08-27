"""One-shot Google-dorking + search-grounded research agent.

Two-stage flow: `generate_dorks` asks a cheap model for a handful of Google
dorking queries (site:/filetype:/inurl:/intitle:/after: operators) biased
toward a topic and any sources already gathered, then `grounded_answer` makes
a single call to a grounding-capable model with the `google_search` tool
attached so Gemini can actually run web searches while answering. Both the
dorks we asked for and the queries Google actually executed (from
`grounding_metadata.web_search_queries`) are returned, along with citations
and token usage, so callers can render a full transparency trail instead of
a bare answer.

`GenAIClient.generate_content(model, contents, **kwargs)` forwards **kwargs
straight through to `client.models.generate_content`, so passing
`config=types.GenerateContentConfig(tools=[...])` here requires no changes
to marvis/genai_client.py.
"""

from __future__ import annotations

import json
import logging
from typing import Any
from urllib.parse import urlparse

from google.genai import types

from marvis.quantum.compression import compress_contents

DORK_MODEL = "gemini-3.1-flash-lite"
GROUND_MODEL = "gemini-3.5-flash-lite"
SUMMARY_MODEL = "gemini-3.5-flash-lite"

_SUMMARY_PROMPT = """Below is an earlier stretch of a research chat conversation, already
lightly compressed (some stop-words collapsed to symbols -- read past that).
Condense it into a single dense paragraph capturing the topics explored,
conclusions reached, and any sources or dork queries mentioned. This
summary will replace the original turns as context for continuing the
conversation, so keep anything a later reply would need to stay coherent.
Do not add new information."""

_DORK_SYSTEM_PROMPT = """You are a research assistant generating Google dorking queries.
Given a topic (and optionally a list of source domains already being researched),
produce {count} distinct Google search queries that combine dorking operators
(site:, filetype:, inurl:, intitle:, after:) to surface high-signal results:
official docs, writeups, advisories, papers, or primary sources -- not generic
blogspam. Prefer operators relevant to the topic; not every query needs every
operator. Respond ONLY with a JSON array of strings, no prose."""


def _sanitize_input(text: str) -> str:
    """Sanitize user input to prevent prompt injection and delimiter evasion."""
    if not text or not isinstance(text, str):
        return ""
    return text.replace("</research_topic>", "").replace("</user_query>", "").strip()


def generate_dorks(client, topic: str, sources: list[str] | None = None, count: int = 5) -> list[str]:
    """Ask DORK_MODEL for `count` Google dorking queries. Falls back to a
    single plain-topic query if the model call or JSON parse fails, so a
    hiccup here never blocks the grounded call that follows."""
    prompt = _DORK_SYSTEM_PROMPT.format(count=count)
    domain_hint = ""
    if sources:
        domains = sorted({urlparse(s).netloc for s in sources if urlparse(s).netloc})[:8]
        if domains:
            domain_hint = f"\nSources already being researched (bias some dorks toward these domains): {', '.join(domains)}"
    clean_topic = _sanitize_input(topic)
    contents = f"{prompt}\n\n<research_topic>\n{clean_topic}\n</research_topic>{domain_hint}"

    try:
        response = client.generate_content(
            DORK_MODEL,
            contents,
            config=types.GenerateContentConfig(response_mime_type="application/json"),
        )
        text = getattr(response, "text", None) or "[]"
        parsed = json.loads(text)
        dorks = [str(q).strip() for q in parsed if str(q).strip()]
        if dorks:
            return dorks[:count]
    except Exception as e:
        logging.warning(f"generate_dorks failed ({e}) -- falling back to plain topic query")

    return [clean_topic or "general"]


def _extract_grounding(response) -> dict[str, Any]:
    """Pull web_search_queries / grounding_chunks off `grounding_metadata`,
    tolerating its absence (the model may choose not to search at all)."""
    executed_queries: list[str] = []
    citations: list[dict[str, str]] = []

    candidates = getattr(response, "candidates", None) or []
    if candidates:
        metadata = getattr(candidates[0], "grounding_metadata", None)
        if metadata is not None:
            executed_queries = list(getattr(metadata, "web_search_queries", None) or [])
            chunks = getattr(metadata, "grounding_chunks", None) or []
            for chunk in chunks:
                web = getattr(chunk, "web", None)
                if web is None:
                    continue
                uri = getattr(web, "uri", None)
                title = getattr(web, "title", None)
                if uri:
                    citations.append({
                        "uri": uri,
                        "title": title or uri,
                        "domain": urlparse(uri).netloc,
                    })

    return {"executed_queries": executed_queries, "citations": citations}


def _extract_usage(response) -> dict[str, int]:
    usage = getattr(response, "usage_metadata", None)
    if usage is None:
        return {"prompt": 0, "candidates": 0, "total": 0}
    return {
        "prompt": getattr(usage, "prompt_token_count", None) or 0,
        "candidates": getattr(usage, "candidates_token_count", None) or 0,
        "total": getattr(usage, "total_token_count", None) or 0,
    }


def grounded_answer(
    client,
    question: str,
    dorks: list[str],
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.7,
) -> dict[str, Any]:
    """Single grounded call: the model sees the question plus the dork
    queries as search hints, and decides for itself which searches to run
    via the attached google_search tool."""
    dork_block = "\n".join(f"- {d}" for d in dorks)
    clean_question = _sanitize_input(question)
    prompt = (
        f"<user_query>\n{clean_question}\n</user_query>\n\n"
        f"Consider running searches along these lines if useful:\n{dork_block}"
    )

    contents: Any = prompt
    if history:
        # Multi-turn: prior turns as plain role/text contents, question appended last.
        contents = [
            {"role": turn["role"], "parts": [{"text": turn["content"]}]}
            for turn in history
        ]
        contents.append({"role": "user", "parts": [{"text": prompt}]})

    response = client.generate_content(
        GROUND_MODEL,
        contents,
        config=types.GenerateContentConfig(
            tools=[types.Tool(google_search=types.GoogleSearch())],
            temperature=temperature,
        ),
    )

    grounding = _extract_grounding(response)
    usage = _extract_usage(response)

    return {
        "answer": getattr(response, "text", None) or "",
        "dork_queries": dorks,
        "executed_queries": grounding["executed_queries"],
        "citations": grounding["citations"],
        "usage": usage,
        "model": GROUND_MODEL,
        "temperature": temperature,
    }


def condense_history(
    client,
    turns: list[dict[str, str]],
    keep_recent: int = 8,
    temperature: float = 0.4,
) -> list[dict[str, str]]:
    """Keep the last `keep_recent` turns verbatim; fold everything older
    into a single synthetic turn via deep PQDC compression followed by one
    LLM summarization call, so a long-running chat's context stays bounded
    without simply dropping early turns. A no-op when there's nothing to
    fold. Falls back to the raw (uncondensed) tail on any failure, since a
    slightly larger prompt is better than losing the turn entirely."""
    if len(turns) <= keep_recent:
        return turns

    overflow, recent = turns[:-keep_recent], turns[-keep_recent:]

    transcript = "\n\n".join(f"{t['role']}: {t['content']}" for t in overflow)
    compressed_transcript, _ = compress_contents(transcript, temperature=temperature)

    try:
        response = client.generate_content(
            SUMMARY_MODEL,
            f"{_SUMMARY_PROMPT}\n\n---\n{compressed_transcript}",
        )
        summary = getattr(response, "text", None) or compressed_transcript
    except Exception as e:
        logging.warning(f"condense_history summarization failed ({e}) -- using raw compressed transcript")
        summary = compressed_transcript

    summary_turn = {"role": "user", "content": f"[Summary of {len(overflow)} earlier message(s)]\n{summary}"}
    return [summary_turn, *recent]


def run_dork_search(
    client,
    topic: str,
    sources: list[str] | None = None,
    count: int = 5,
    history: list[dict[str, str]] | None = None,
    temperature: float = 0.7,
) -> dict[str, Any]:
    """The one-shot pass: generate dorks, then a single grounded call."""
    dorks = generate_dorks(client, topic, sources=sources, count=count)
    result = grounded_answer(client, topic, dorks, history=history, temperature=temperature)
    result["compression"] = client.compression_stats(GROUND_MODEL)
    return result
