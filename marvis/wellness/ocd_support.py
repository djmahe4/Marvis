"""OCD support and grounding techniques engine."""

from enum import Enum
import re


class GroundingTechnique(str, Enum):
    FIVE_SENSES = "five_senses"
    BOX_BREATHING = "box_breathing"
    CBT_REFRAME = "cbt_reframe"


class OCDSupportEngine:
    """Detects loop/reassurance patterns and provides grounding exercises."""

    REASSURANCE_PATTERNS = [
        r"\bare you sure\b",
        r"\bis it (really )?(safe|ok|fine|dangerous|ruined|contaminated)\b",
        r"\bwhat if\b",
        r"\bpromise me\b",
        r"\bcan you guarantee\b",
        r"\bdid i (mess up|make a mistake|hurt someone|leave.*open|leave.*on)\b",
        r"\bwill anything bad happen\b",
        r"\btell me again\b",
        r"\bdouble check\b",
        r"\bcertain\b",
        r"\b100%\b",
        r"\bright about\b",
        r"\bmiss(ed)? anything\b",
        r"\bmiss(ed)? nothing\b",
    ]

    def analyze_interaction_pattern(self, recent_queries: list[str]) -> tuple[bool, str]:
        """Detect loops or reassurance-seeking and return advice with grounding recommendations."""
        if not recent_queries:
            return False, "No interaction history provided."

        reassurance_count = 0
        for query in recent_queries:
            cleaned = query.strip().lower()
            if any(re.search(pat, cleaned) for pat in self.REASSURANCE_PATTERNS):
                reassurance_count += 1

        normalized_queries = [q.strip().lower() for q in recent_queries if q.strip()]
        unique_queries = set(normalized_queries)
        is_repetitive = len(normalized_queries) >= 3 and len(unique_queries) <= (len(normalized_queries) // 2 + 1)
        is_reassurance_seeking = reassurance_count >= 2 or (len(recent_queries) <= 2 and reassurance_count >= 1)

        is_flagged = is_repetitive or is_reassurance_seeking

        if is_flagged:
            advice = (
                "Reassurance-seeking or repetitive loop pattern detected. "
                "Instead of answering certainty-seeking loops directly, practice distress tolerance and grounding. "
                "Recommended: Use box breathing (BOX_BREATHING) or sensory grounding (FIVE_SENSES) to center yourself."
            )
        else:
            advice = "Interaction pattern appears balanced. Grounding exercises remain available if needed."

        return is_flagged, advice

    def get_grounding_exercise(self, technique: GroundingTechnique) -> dict:
        """Return the structured protocol for the requested grounding technique."""
        if technique == GroundingTechnique.FIVE_SENSES or technique == GroundingTechnique.FIVE_SENSES.value:
            return {
                "technique": GroundingTechnique.FIVE_SENSES.value,
                "title": "5-4-3-2-1 Sensory Grounding",
                "steps": [
                    "Acknowledge 5 things you can see around you.",
                    "Acknowledge 4 things you can physically touch or feel.",
                    "Acknowledge 3 things you can hear.",
                    "Acknowledge 2 things you can smell.",
                    "Acknowledge 1 thing you can taste.",
                ],
            }
        elif technique == GroundingTechnique.BOX_BREATHING or technique == GroundingTechnique.BOX_BREATHING.value:
            return {
                "technique": GroundingTechnique.BOX_BREATHING.value,
                "title": "Box Breathing",
                "inhale_seconds": 4,
                "hold_seconds": 4,
                "exhale_seconds": 4,
                "pause_seconds": 4,
                "instructions": "Inhale for 4s, hold for 4s, exhale for 4s, pause for 4s. Repeat 4 cycles.",
            }
        elif technique == GroundingTechnique.CBT_REFRAME or technique == GroundingTechnique.CBT_REFRAME.value:
            return {
                "technique": GroundingTechnique.CBT_REFRAME.value,
                "title": "CBT Cognitive Defusion & Reframe",
                "prompts": [
                    "Notice the thought: 'I am having the thought that...'",
                    "Identify the cognitive distortion (e.g., Catastrophizing, All-or-Nothing, Emotional Reasoning).",
                    "Evaluate evidence: What fact-based evidence supports or refutes this worry?",
                    "Embrace uncertainty: 'I can tolerate not knowing with 100% certainty right now.'",
                ],
            }
        else:
            raise ValueError(f"Unknown grounding technique: {technique}")
