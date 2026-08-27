"""Tests for disk persistence of RPD rate limiting in RateLimiter."""
import json
import time
from pathlib import Path
from marvis.genai_client import RateLimiter

def test_rpd_persists_to_disk(tmp_path: Path):
    persist_file = tmp_path / "rpd_usage.json"
    limiter1 = RateLimiter(persist_path=persist_file)
    limiter1.record_request("gemma-4-26b")
    limiter1.record_request("gemma-4-26b")
    assert limiter1.current_rpd("gemma-4-26b") == 2

    assert persist_file.exists()
    with open(persist_file, "r") as f:
        data = json.load(f)
    assert data["rpd_counts"]["gemma-4-26b"] == 2
    assert data["date"] == time.strftime("%Y-%m-%d")

    # Second instance loads from disk
    limiter2 = RateLimiter(persist_path=persist_file)
    assert limiter2.current_rpd("gemma-4-26b") == 2
    limiter2.record_request("gemma-4-26b")
    assert limiter2.current_rpd("gemma-4-26b") == 3
