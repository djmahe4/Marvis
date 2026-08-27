# marvis/study/ebbinghaus.py
"""Ebbinghaus forgetting curve & spaced repetition scheduler.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Optional


def calculate_retention(elapsed_days: float, stability: float = 5.0) -> float:
    """Calculates R = exp(-t / S) retention probability."""
    if stability <= 0:
        return 0.0
    if elapsed_days < 0:
        elapsed_days = 0.0
    return math.exp(-elapsed_days / stability)


class EbbinghausScheduler:
    """SuperMemo SM-2 based spaced repetition scheduler."""

    @staticmethod
    def compute_next_interval(
        current_ease: float,
        current_interval: int,
        repetitions: int,
        grade: int,
    ) -> tuple[float, int, int]:
        """SM-2 update algorithm.
        grade: 0..5 (3+ is passing/recalled).
        Returns (new_ease, new_interval_days, new_repetitions).
        """
        # Constrain grade 0..5
        grade = max(0, min(5, grade))

        # EF' = EF + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
        new_ease = current_ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
        new_ease = max(1.3, round(new_ease, 4))

        if grade >= 3:
            new_repetitions = repetitions + 1
            if new_repetitions == 1:
                new_interval = 1
            elif new_repetitions == 2:
                new_interval = 6
            else:
                new_interval = max(1, round(current_interval * new_ease))
        else:
            new_repetitions = 0
            new_interval = 1

        return new_ease, new_interval, new_repetitions

    def schedule_next(
        self,
        current_ease: float = 2.5,
        current_interval: int = 1,
        repetitions: int = 0,
        grade: int = 4,
        now: Optional[datetime] = None,
    ) -> dict:
        """Helper to calculate next interval and due timestamp."""
        now = now or datetime.utcnow()
        new_ease, new_interval, new_reps = self.compute_next_interval(
            current_ease, current_interval, repetitions, grade
        )
        due_date = now + timedelta(days=new_interval)
        return {
            "ease_factor": new_ease,
            "interval_days": new_interval,
            "repetitions": new_reps,
            "due_date": due_date.isoformat(),
        }
