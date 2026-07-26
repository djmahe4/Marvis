# marvis/study/scheduler.py
"""Pure scheduling functions for the study surface -- SM-2 spaced repetition
and Eisenhower-matrix quadrant classification. No I/O; unit-tested directly.
"""
from datetime import datetime, timedelta


def sm2(ease_factor: float, interval_days: int, repetitions: int, grade: int) -> tuple[float, int, int]:
    """SM-2 update. `grade` is 0..5.

    grade >= 3 (recalled): repetitions increments, interval grows
      (1 -> 6 -> interval * ease_factor), ease_factor is adjusted by the
      standard SM-2 formula and floored at 1.3.
    grade < 3 (forgotten): repetitions resets to 0, interval resets to 1.
      ease_factor is still adjusted (and still floored at 1.3).
    """
    new_ease_factor = ease_factor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
    new_ease_factor = max(1.3, new_ease_factor)

    if grade >= 3:
        new_repetitions = repetitions + 1
        if new_repetitions == 1:
            new_interval = 1
        elif new_repetitions == 2:
            new_interval = 6
        else:
            new_interval = round(interval_days * new_ease_factor)
    else:
        new_repetitions = 0
        new_interval = 1

    return new_ease_factor, new_interval, new_repetitions


def next_due(now: datetime, interval_days: int) -> datetime:
    return now + timedelta(days=interval_days)


def quadrant(urgent: bool, important: bool) -> str:
    """Eisenhower matrix classification."""
    if urgent and important:
        return "do"
    if not urgent and important:
        return "schedule"
    if urgent and not important:
        return "delegate"
    return "eliminate"
