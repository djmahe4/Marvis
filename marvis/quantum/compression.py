# marvis/quantum/compression.py
"""Policy layer over `pqdc.quantum_compress` -- keeps the compression
algorithm itself a pure, stateless function while this module knows about
the two `contents` shapes `TaskOrchestrator._run_task_background` and
`GenAIClient.generate_content` actually pass around: a plain prompt string,
or a `list` of genai `Part`-like objects/strings (as built from
`task.payload["parts"]`).
"""

from __future__ import annotations

from typing import Any

from marvis.quantum.pqdc import compression_ratio, quantum_compress


def _rough_token_count(text: str) -> int:
    """Same crude fallback estimator GenAIClient.count_tokens falls back to
    (len // 4) -- used here only for the stats dict, not as a rate-limit
    source of truth."""
    return max(1, len(text) // 4)


def _compress_text_part(part: Any, temperature: float, seed: int | None) -> tuple[Any, dict[str, Any]]:
    if isinstance(part, str):
        compressed = quantum_compress(part, temperature=temperature, seed=seed)
        return compressed, {
            "original_tokens": _rough_token_count(part),
            "compressed_tokens": _rough_token_count(compressed),
            "ratio": compression_ratio(part, compressed),
        }
    # Non-text parts (images, blobs, dict-shaped genai Parts, etc.) pass
    # through untouched -- compression only ever applies to text.
    text = None
    if isinstance(part, dict):
        text = part.get("text")
    else:
        text = getattr(part, "text", None)
    if text is None:
        return part, {"original_tokens": 0, "compressed_tokens": 0, "ratio": 1.0}

    compressed_text = quantum_compress(text, temperature=temperature, seed=seed)
    stats = {
        "original_tokens": _rough_token_count(text),
        "compressed_tokens": _rough_token_count(compressed_text),
        "ratio": compression_ratio(text, compressed_text),
    }
    if isinstance(part, dict):
        new_part = dict(part)
        new_part["text"] = compressed_text
        return new_part, stats
    # Best-effort for object-shaped parts: mutate a shallow copy's .text if
    # possible, else fall back to returning the compressed string itself.
    try:
        part.text = compressed_text
        return part, stats
    except AttributeError:
        return compressed_text, stats


def compress_contents(
    contents: "str | list[Any]", temperature: float = 0.7, seed: int | None = None
) -> tuple["str | list[Any]", dict[str, Any]]:
    """Compress `contents` (a prompt string, or a list of parts) at the
    given `temperature` (< 1 favors more compression). Returns
    `(compressed_contents, stats)` where `stats` is
    `{original_tokens, compressed_tokens, ratio, temperature}` summed across
    every text part touched.
    """
    if isinstance(contents, str):
        compressed, stats = _compress_text_part(contents, temperature, seed)
        stats["temperature"] = temperature
        return compressed, stats

    compressed_list: list[Any] = []
    total_original = 0
    total_compressed = 0
    for part in contents:
        new_part, part_stats = _compress_text_part(part, temperature, seed)
        compressed_list.append(new_part)
        total_original += part_stats["original_tokens"]
        total_compressed += part_stats["compressed_tokens"]

    ratio = (total_compressed / total_original) if total_original else 1.0
    return compressed_list, {
        "original_tokens": total_original,
        "compressed_tokens": total_compressed,
        "ratio": ratio,
        "temperature": temperature,
    }
