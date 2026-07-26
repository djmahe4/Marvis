# tests/test_rate_limiter_tpm_verdict.py
"""RateLimiter.check_and_wait used to block (time.sleep) on TPM pressure.
It now returns a TpmVerdict so GenAIClient.generate_content can compress
via PQDC first, only falling back to a blocking sleep if that's not
enough (marvis/genai_client.py)."""

import time

from marvis.genai_client import RateLimiter, TpmVerdict


def test_check_and_wait_proceeds_under_tpm_budget() -> None:
    limiter = RateLimiter(rpm=100, tpm_limits={"gemma-4-31b-it": 16_000})
    verdict = limiter.check_and_wait("gemma-4-31b-it", estimated_tokens=1000)
    assert isinstance(verdict, TpmVerdict)
    assert verdict.action == "proceed"


def test_check_and_wait_returns_compress_verdict_over_tpm_budget_without_sleeping() -> None:
    limiter = RateLimiter(rpm=100, tpm_limits={"gemma-4-31b-it": 16_000})
    start = time.monotonic()
    verdict = limiter.check_and_wait("gemma-4-31b-it", estimated_tokens=20_000)
    elapsed = time.monotonic() - start
    assert verdict.action == "compress"
    assert verdict.headroom == 16_000
    # The whole point: no blocking sleep on the compress path.
    assert elapsed < 1.0


def test_check_and_wait_raises_on_rpd_exhaustion() -> None:
    limiter = RateLimiter(rpm=100, rpd_limits={"gemini-2.5-flash": 1})
    limiter.record_request("gemini-2.5-flash", tokens_used=10)
    try:
        limiter.check_and_wait("gemini-2.5-flash", estimated_tokens=10)
        assert False, "expected ValueError"
    except ValueError as error:
        assert "RPD limit" in str(error)
