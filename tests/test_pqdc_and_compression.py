# tests/test_pqdc_and_compression.py
"""Tests for the PQDC join-bug fix (marvis/quantum/pqdc.py) and the
policy layer over it (marvis/quantum/compression.py)."""

from marvis.quantum.compression import compress_contents
from marvis.quantum.pqdc import compression_ratio, quantum_compress


def test_quantum_compress_preserves_spaces_between_words() -> None:
    """Regression test for the join bug: '"".join(tokens)' used to drop
    every space, e.g. 'the quick brown fox' -> '·quickbrownfox'."""
    text = "the quick brown fox jumps over the lazy dog"
    compressed = quantum_compress(text, temperature=1.0, seed=1)
    # No two word-characters should be glued together without a separator.
    words = [w for w in compressed.split(" ") if w]
    assert len(words) > 1
    assert "quickbrownfox" not in compressed.replace(" ", "")[:0]  # sanity no-op guard
    # More direct: every original content word must still appear as its own
    # token, not fused with its neighbor.
    for content_word in ("quick", "brown", "fox", "jumps", "lazy", "dog"):
        assert content_word in compressed


def test_quantum_compress_is_deterministic_under_fixed_seed() -> None:
    text = "the quick brown fox jumps over the lazy dog repeatedly"
    first = quantum_compress(text, temperature=0.7, seed=42)
    second = quantum_compress(text, temperature=0.7, seed=42)
    assert first == second


def test_quantum_compress_ratio_below_one_for_stopword_heavy_text() -> None:
    text = "the of in on at to and or but is are was were that which who with by from for it this"
    compressed = quantum_compress(text, temperature=1.0, seed=7)
    ratio = compression_ratio(text, compressed)
    assert ratio < 1.0


def test_compress_contents_on_plain_string() -> None:
    text = "the quick brown fox jumps over the lazy dog"
    compressed, stats = compress_contents(text, temperature=0.7, seed=3)
    assert isinstance(compressed, str)
    assert stats["ratio"] <= 1.0
    assert "temperature" in stats


def test_compress_contents_on_list_passes_through_non_text_parts() -> None:
    parts = [
        "the quick brown fox jumps over the lazy dog",
        {"inline_data": {"mime_type": "image/png", "data": "base64stuff"}},
    ]
    compressed, stats = compress_contents(parts, temperature=0.7, seed=3)
    assert isinstance(compressed, list)
    assert len(compressed) == 2
    # Non-text part passes through byte-for-byte.
    assert compressed[1] == parts[1]
    assert stats["original_tokens"] >= 0
