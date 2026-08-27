"""
Probabilistic Quantum Density Compression (PQDC) for text.
- Every word occupies a position in 1-D semantic space.
- Stop-words have low semantic density, content words have high density.
- "Connections" between words are probabilistic, based on local density.
- The algorithm collapses low-density words into symbols or deletes them, while preserving high-density content words.
- The process is lossy and stochastic, controlled by a temperature parameter.
- Temperature < 1 favors more compression, temperature > 1 favors less compression.
"""


import random
import re
from collections import defaultdict

# Simple stop-word density table (can be replaced by real embeddings)
STOP_DENSITY = {
    "the": 0.08, "a": 0.09, "an": 0.09, "of": 0.12, "in": 0.15,
    "on": 0.14, "at": 0.13, "to": 0.16, "and": 0.18, "or": 0.17,
    "but": 0.19, "is": 0.20, "are": 0.20, "was": 0.19, "were": 0.19,
    "that": 0.22, "which": 0.21, "who": 0.21, "with": 0.18,
    "by": 0.17, "from": 0.16, "for": 0.17, "it": 0.14, "this": 0.15
}

SYMBOL_MAP = {
    "the": "·", "a": "·", "an": "·",
    "of": "/", "in": "/", "on": "/", "at": "/", "to": "/",
    "and": "*", "or": "+", "but": "+",
    "is": "=", "are": "=", "was": "=", "were": "=",
    "that": "→", "which": "→", "who": "→",
    "with": "@", "by": "@", "from": "@", "for": "@",
    "it": "°", "this": "°"
}

def local_density(tokens, idx, window=2):
    """Crude local semantic density."""
    left = tokens[max(0, idx-window):idx]
    right = tokens[idx+1:idx+1+window]
    neighbors = left + right
    self_w = STOP_DENSITY.get(tokens[idx].lower(), 0.85)  # content words high
    neigh_w = sum(STOP_DENSITY.get(t.lower(), 0.85) for t in neighbors) / max(1, len(neighbors))
    return (self_w + neigh_w) / 2

_NO_SPACE_BEFORE = set(",.;:!?)]}'\"")
_NO_SPACE_AFTER = set("([{'\"")


def _join_tokens(tokens: list[str]) -> str:
    """Reassemble tokens with punctuation-aware spacing.

    A plain `"".join(tokens)` silently drops every space that separated
    two word/symbol tokens (e.g. "the quick brown fox" -> "·quickbrownfox"),
    and no later whitespace-collapsing regex can recover spaces that were
    never emitted. This inserts a space between tokens unless the boundary
    is adjacent to punctuation that conventionally hugs its neighbor.
    """
    if not tokens:
        return ""
    parts = [tokens[0]]
    for prev, tok in zip(tokens, tokens[1:]):
        if tok and tok[0] in _NO_SPACE_BEFORE:
            parts.append(tok)
        elif prev and prev[-1] in _NO_SPACE_AFTER:
            parts.append(tok)
        else:
            parts.append(" ")
            parts.append(tok)
    return "".join(parts)


def compression_ratio(original: str, compressed: str) -> float:
    """Character-length ratio of `compressed` to `original`, in (0, 1] for
    any real compression (>1 would mean the output grew, which shouldn't
    happen but isn't clamped so callers can detect it)."""
    if not original:
        return 1.0
    return len(compressed) / len(original)


def quantum_compress(text: str, temperature: float = 0.7, seed: int = None) -> str:
    if seed is not None:
        random.seed(seed)

    tokens = re.findall(r"\w+|[^\w\s]", text)
    result = []

    for i, tok in enumerate(tokens):
        low = tok.lower()
        if low not in STOP_DENSITY:
            result.append(tok)
            continue

        dens = local_density(tokens, i)
        # Sigmoid-style collapse probability
        p_collapse = 1 / (1 + pow(2.718, 8 * (dens - 0.25)))
        p_collapse = min(0.97, p_collapse * temperature)

        if random.random() < p_collapse:
            symbol = SYMBOL_MAP.get(low, "")
            if symbol:
                result.append(symbol)
            # else pure deletion
        else:
            result.append(tok)

    # Reassemble with punctuation-aware spacing (see _join_tokens), then
    # light cleanup of consecutive symbols and any double spaces that
    # slipped through when a symbol/deletion left a run of them.
    compressed = _join_tokens(result)
    compressed = re.sub(r"([·/=+→@°])\1+", r"\1", compressed)
    compressed = re.sub(r"\s+", " ", compressed).strip()
    return compressed