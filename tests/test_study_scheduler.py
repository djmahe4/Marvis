from datetime import datetime, timedelta

from marvis.study.scheduler import next_due, quadrant, sm2


def test_grade_ge_3_grows_interval_and_increments_repetitions():
    ease, interval, reps = sm2(ease_factor=2.5, interval_days=0, repetitions=0, grade=5)
    assert reps == 1
    assert interval == 1

    ease2, interval2, reps2 = sm2(ease_factor=ease, interval_days=interval, repetitions=reps, grade=5)
    assert reps2 == 2
    assert interval2 == 6

    ease3, interval3, reps3 = sm2(ease_factor=ease2, interval_days=interval2, repetitions=reps2, grade=5)
    assert reps3 == 3
    assert interval3 > interval2


def test_grade_lt_3_resets_repetitions_and_interval():
    ease, interval, reps = sm2(ease_factor=2.5, interval_days=20, repetitions=4, grade=5)
    assert reps == 5
    ease2, interval2, reps2 = sm2(ease_factor=ease, interval_days=interval, repetitions=reps, grade=1)
    assert reps2 == 0
    assert interval2 == 1


def test_ease_factor_floors_at_1_3():
    ease = 1.3
    for _ in range(20):
        ease, _interval, _reps = sm2(ease_factor=ease, interval_days=1, repetitions=0, grade=0)
    assert ease == 1.3


def test_next_due_adds_interval_days():
    now = datetime(2026, 1, 1)
    due = next_due(now, 5)
    assert due == now + timedelta(days=5)


def test_quadrant_truth_table():
    assert quadrant(urgent=True, important=True) == "do"
    assert quadrant(urgent=False, important=True) == "schedule"
    assert quadrant(urgent=True, important=False) == "delegate"
    assert quadrant(urgent=False, important=False) == "eliminate"
