"""Bloch Sphere mathematics and dynamic quantum circuit/state explorations."""

import cmath
import json
import logging
import math
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


@dataclass
class BlochState:
    alpha: complex
    beta: complex
    theta: float
    phi: float

    @classmethod
    def from_amplitudes(cls, alpha: complex, beta: complex) -> "BlochState":
        norm = math.sqrt(abs(alpha) ** 2 + abs(beta) ** 2)
        if norm == 0:
            alpha = 1.0 + 0.0j
            beta = 0.0 + 0.0j
            norm = 1.0
        alpha = alpha / norm
        beta = beta / norm

        # theta = 2 * acos(|alpha|)
        mag_alpha = min(max(abs(alpha), 0.0), 1.0)
        theta = 2.0 * math.acos(mag_alpha)

        # phi = phase(beta) - phase(alpha)
        phi = (cmath.phase(beta) - cmath.phase(alpha)) % (2.0 * math.pi)

        return cls(alpha=alpha, beta=beta, theta=theta, phi=phi)

    @classmethod
    def from_basis_0(cls) -> "BlochState":
        return cls(alpha=1.0 + 0.0j, beta=0.0 + 0.0j, theta=0.0, phi=0.0)

    @classmethod
    def from_basis_1(cls) -> "BlochState":
        return cls(alpha=0.0 + 0.0j, beta=1.0 + 0.0j, theta=math.pi, phi=0.0)

    def to_cartesian(self) -> Dict[str, float]:
        x = math.sin(self.theta) * math.cos(self.phi)
        y = math.sin(self.theta) * math.sin(self.phi)
        z = math.cos(self.theta)
        return {"x": round(x, 6), "y": round(y, 6), "z": round(z, 6)}


def apply_quantum_gate(state: BlochState, gate: str) -> BlochState:
    """Apply single-qubit quantum gate (H, X, Y, Z, S, T) to BlochState."""
    a, b = state.alpha, state.beta
    g = gate.upper().strip()

    if g == "H":
        inv_sqrt2 = 1.0 / math.sqrt(2)
        new_a = inv_sqrt2 * (a + b)
        new_b = inv_sqrt2 * (a - b)
    elif g == "X":
        new_a = b
        new_b = a
    elif g == "Y":
        new_a = -1j * b
        new_b = 1j * a
    elif g == "Z":
        new_a = a
        new_b = -b
    elif g == "S":
        new_a = a
        new_b = 1j * b
    elif g == "T":
        new_a = a
        new_b = cmath.exp(1j * math.pi / 4) * b
    else:
        raise ValueError(f"Unsupported quantum gate: {gate}")

    return BlochState.from_amplitudes(new_a, new_b)


def generate_quantum_analogy(state: BlochState, concept: str, client: Optional[Any] = None) -> Dict[str, Any]:
    """Dynamically generate cybersecurity/physical analogy for a Bloch state via LLM."""
    coords = state.to_cartesian()
    if not client:
        return {
            "concept": concept,
            "coordinates": coords,
            "analogy": f"State at theta={state.theta:.3f}, phi={state.phi:.3f} represents superposition of {concept} with cartesian bias {coords}."
        }

    system_instruction = (
        "You are a Quantum Computing and Cybersecurity educator. Generate an insightful analogy mapping "
        "the provided single-qubit Bloch state coordinates to cybersecurity/cryptography concepts as JSON "
        "with keys: concept, coordinates, analogy, security_implication."
    )
    prompt = f"Concept: {concept}, Coordinates: {coords}, Theta: {state.theta}, Phi: {state.phi}"
    try:
        resp = client.generate_content(
            contents=prompt,
            system_instruction=system_instruction,
            response_mime_type="application/json"
        )
        raw = resp.text if hasattr(resp, "text") else str(resp)
        return json.loads(raw)
    except Exception as e:
        logger.warning("LLM quantum analogy generation failed: %s", e)
        return {
            "concept": concept,
            "coordinates": coords,
            "analogy": f"State at theta={state.theta:.3f}, phi={state.phi:.3f} represents {concept}.",
            "error": str(e)
        }
