import os
import time
import logging
import threading
from collections import deque
from dataclasses import dataclass
from typing import Any, Deque, Dict, Optional, Tuple

from google import genai
from google.genai.errors import APIError

from marvis.quantum.compression import compress_contents

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s",
)


# Substrings that mark a key value as an unfilled placeholder rather than a
# real credential -- e.g. .env.example's "your-primary-key-here", or the
# "DUMMY_PRIMARY_KEY" fallback marvis/api/state.py substitutes when
# GEMINI_API_KEY is unset. Matched case-insensitively.
_PLACEHOLDER_KEY_MARKERS = ("your-", "-here", "dummy", "changeme", "change_me", "placeholder", "xxx")


def _is_placeholder_key(key: Optional[str]) -> bool:
    """True if `key` is empty/whitespace or looks like an unfilled
    placeholder rather than a real API key."""
    if not key or not key.strip():
        return True
    lowered = key.strip().lower()
    return any(marker in lowered for marker in _PLACEHOLDER_KEY_MARKERS)


import json
from pathlib import Path

@dataclass(slots=True)
class TpmVerdict:
    """Result of `RateLimiter.check_and_wait`: whether the caller can proceed
    immediately, should compress `contents` before retrying (TPM pressure),
    or (RPD) would have already raised. `headroom` is the remaining token
    budget in the current window (0 when already over)."""

    action: str  # "proceed" | "compress"
    headroom: int = 0


class RateLimiter:
    """
    Handles RPM, RPD and per-model TPM with JSON disk persistence for RPD.
    """

    def __init__(
        self,
        rpm: int = 15,
        # Global fallback TPM (used only when a model is not listed below)
        default_tpm: int = 250_000,
        tpm: Optional[int] = None,
        rpd_limits: Optional[Dict[str, int]] = None,
        tpm_limits: Optional[Dict[str, int]] = None,
        window_seconds: float = 60.0,
        persist_path: Optional[Path | str] = None,
    ):
        self.rpm = rpm
        self.default_tpm = tpm if tpm is not None else default_tpm
        self.window = window_seconds
        self.lock = threading.Lock()
        self.persist_path = Path(persist_path) if persist_path else Path(os.environ.get("MARVIS_DATA_DIR", "marvis_data")) / "rpd_usage.json"

        # Requests-per-day limits (custom user limits take priority)
        default_rpd = {
            "gemma-4-31b-it": 1500,
            "gemma-4-26b": 1500,
            "gemini-3.1-flash-lite": 500,
            "gemini-3.5-flash-lite": 500,
            "gemini-2.5-flash": 20,
            "gemini-2.5-flash-lite": 20,
        }
        self.rpd_limits = {**default_rpd, **(rpd_limits or {})}

        # Tokens-per-minute limits (custom user limits take priority)
        default_tpm_limits = {
            # Gemma family – tight limit
            "gemma-4-31b-it": 16_000,
            "gemma-4-26b": 16_000,

            # Gemini Flash family – 250k
            "gemini-2.5-flash": 250_000,
            "gemini-2.5-flash-lite": 250_000,
            "gemini-3.1-flash-lite": 250_000,
            "gemini-3.5-flash-lite": 250_000,
            "gemini-3.5-flash": 250_000,
        }
        self.tpm_limits = {**default_tpm_limits, **(tpm_limits or {})}

        self.rpm_windows: Dict[str, Deque[float]] = {}
        self.tpm_windows: Dict[str, Deque[Tuple[float, int]]] = {}
        self.rpd_counts: Dict[str, int] = {}
        self.start_date = time.strftime("%Y-%m-%d")

        self._load_rpd_from_disk()

    def list_models(self) -> list[str]:
        """Return a list of all models with specific RPD or TPM limits."""
        return list(set(self.rpd_limits.keys()) | set(self.tpm_limits.keys()))

    def _get_tpm_limit(self, model: str) -> int:
        """Return the TPM limit for a specific model (falls back to default)."""
        # Exact match first
        if model in self.tpm_limits:
            return self.tpm_limits[model]

        # Simple prefix / family matching
        model_lower = model.lower()
        if "gemma" in model_lower:
            return 16_000
        if "flash" in model_lower:
            return 250_000

        return self.default_tpm

    def _load_rpd_from_disk(self) -> None:
        """Load persistent RPD counts from disk if available."""
        if not self.persist_path:
            return
        try:
            if self.persist_path.exists():
                with open(self.persist_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, dict) and data.get("date") == self.start_date:
                    self.rpd_counts = data.get("rpd_counts", {})
                    logging.info(f"Loaded persistent RPD counts from {self.persist_path}: {self.rpd_counts}")
                else:
                    logging.info("RPD persistent date mismatch or stale data. Resetting RPD counts.")
                    self.rpd_counts = {}
                    self._save_rpd_to_disk()
        except Exception as err:
            logging.warning(f"Failed to load RPD counts from {self.persist_path}: {err}")

    def _save_rpd_to_disk(self) -> None:
        """Persist current RPD counts to disk."""
        if not self.persist_path:
            return
        try:
            self.persist_path.parent.mkdir(parents=True, exist_ok=True)
            with open(self.persist_path, "w", encoding="utf-8") as f:
                json.dump({"date": self.start_date, "rpd_counts": self.rpd_counts}, f, indent=2)
        except Exception as err:
            logging.warning(f"Failed to save RPD counts to {self.persist_path}: {err}")

    def _reset_rpd_if_new_day(self) -> None:
        current_date = time.strftime("%Y-%m-%d")
        if current_date != self.start_date:
            logging.info("New day detected. Resetting RPD counts.")
            self.rpd_counts = {}
            self.start_date = current_date
            self._save_rpd_to_disk()

    def _prune_rpm(self, model: str, now: float) -> None:
        if model not in self.rpm_windows:
            self.rpm_windows[model] = deque()
        while self.rpm_windows[model] and now - self.rpm_windows[model][0] >= self.window:
            self.rpm_windows[model].popleft()

    def _prune_tpm(self, model: str, now: float) -> None:
        if model not in self.tpm_windows:
            self.tpm_windows[model] = deque()
        while self.tpm_windows[model] and now - self.tpm_windows[model][0][0] >= self.window:
            self.tpm_windows[model].popleft()

    def current_tpm(self, model: str) -> int:
        if model not in self.tpm_windows:
            return 0
        return sum(tokens for _, tokens in self.tpm_windows[model])

    def current_rpm(self, model: str) -> int:
        if model not in self.rpm_windows:
            return 0
        return len(self.rpm_windows[model])

    def current_rpd(self, model: str) -> int:
        return self.rpd_counts.get(model, 0)

    def check_and_wait(self, model: str, estimated_tokens: int = 0) -> TpmVerdict:
        """Block on RPD (raise) and RPM (sleep, unchanged) as before. On TPM
        pressure, instead of sleeping up to ~60s, return a `"compress"`
        verdict immediately so the caller can shrink `contents` and retry --
        `wait_for_tpm` below is the fallback blocking path for when
        compression still isn't enough."""
        while True:
            with self.lock:
                self._reset_rpd_if_new_day()

                # RPD check
                limit = self.rpd_limits.get(model, 1500)
                if self.rpd_counts.get(model, 0) >= limit:
                    raise ValueError(
                        f"RPD limit of {limit} exceeded for model {model}"
                    )

                now = time.time()
                tpm_limit = self._get_tpm_limit(model)

                self._prune_rpm(model, now)
                self._prune_tpm(model, now)
                tokens_in_window = self.current_tpm(model)

                rpm_sleep = 0.0
                if len(self.rpm_windows[model]) >= self.rpm:
                    rpm_sleep = self.window - (now - self.rpm_windows[model][0])

                if rpm_sleep > 0:
                    sleep_for = rpm_sleep
                elif tokens_in_window + estimated_tokens > tpm_limit:
                    headroom = max(0, tpm_limit - tokens_in_window)
                    return TpmVerdict(action="compress", headroom=headroom)
                else:
                    return TpmVerdict(
                        action="proceed",
                        headroom=max(0, tpm_limit - tokens_in_window - estimated_tokens),
                    )

            logging.warning(
                f"Rate limit hit (RPM) for {model}. Sleeping {sleep_for:.2f}s"
            )
            time.sleep(sleep_for)

    def wait_for_tpm(self, model: str) -> None:
        """Blocking fallback for when TPM pressure persists even after
        compression -- the original always-sleep behaviour, used only as a
        last resort now."""
        with self.lock:
            now = time.time()
            sleep_for = 0.0
            if self.tpm_windows.get(model):
                oldest_ts, _ = self.tpm_windows[model][0]
                sleep_for = self.window - (now - oldest_ts) + 0.05
        if sleep_for > 0:
            logging.warning(
                f"TPM pressure for {model} persists after compression. Sleeping {sleep_for:.2f}s"
            )
            time.sleep(sleep_for)

    def record_request(self, model: str, tokens_used: int = 0) -> None:
        with self.lock:
            now = time.time()
            self._prune_rpm(model, now)
            self._prune_tpm(model, now)

            self.rpm_windows[model].append(now)
            if tokens_used > 0:
                self.tpm_windows[model].append((now, tokens_used))

            self.rpd_counts[model] = self.rpd_counts.get(model, 0) + 1
            self._save_rpd_to_disk()

            tpm_limit = self._get_tpm_limit(model)
            logging.info(
                f"Recorded {model}: "
                f"RPD={self.rpd_counts[model]}/{self.rpd_limits.get(model, '?')} | "
                f"RPM={len(self.rpm_windows[model])}/{self.rpm} | "
                f"TPM≈{self.current_tpm(model):,}/{tpm_limit:,}"
            )

class GenAIClient:
    """
    Rate-limited Google GenAI client with:
    - RPM / RPD / TPM enforcement
    - Automatic token counting
    - Key rotation
    - Exponential backoff
    - Full non-streaming responses
    """

    def __init__(
        self,
        primary_key: Optional[str] = None,
        secondary_key: Optional[str] = None,
        rpm: int = 15,
        tpm: Optional[int] = None,
        default_tpm: int = 250_000,
        tpm_limits: Optional[Dict[str, int]] = None,
        rpd_limits: Optional[Dict[str, int]] = None,
    ):
        self.primary_key = primary_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
        resolved_secondary = secondary_key or os.environ.get("GEMINI_API_KEY_SECONDARY")
        if _is_placeholder_key(resolved_secondary):
            if resolved_secondary:
                logging.warning(
                    "GEMINI_API_KEY_SECONDARY looks like an unfilled placeholder "
                    "-- discarding it. Key rotation on failure/exhaustion is disabled "
                    "until a real secondary key is configured."
                )
            resolved_secondary = None
        self.secondary_key = resolved_secondary
        self.current_key = self.primary_key

        if not self.current_key:
            raise ValueError(
                "No API key found. Set GEMINI_API_KEY / GOOGLE_API_KEY "
                "or pass primary_key=..."
            )

        eff_tpm = tpm if tpm is not None else default_tpm
        self.rate_limiter = RateLimiter(
            rpm=rpm,
            default_tpm=eff_tpm,
            tpm=eff_tpm,
            rpd_limits=rpd_limits,
            tpm_limits=tpm_limits,
        )
        self._init_client()
        # Cumulative PQDC compression telemetry, per model.
        self._compression_events: Dict[str, list] = {}

    def record_compression(self, model: str, stats: Dict[str, Any], trigger: str = "tpm") -> None:
        event = {**stats, "trigger": trigger}
        self._compression_events.setdefault(model, []).append(event)

    def compression_stats(self, model: str) -> Dict[str, Any]:
        """Cumulative compression telemetry for `model`: how many times
        compression fired, and the average/last ratio observed."""
        events = self._compression_events.get(model, [])
        if not events:
            return {"count": 0, "avg_ratio": 1.0, "last_ratio": 1.0}
        ratios = [e["ratio"] for e in events]
        return {
            "count": len(events),
            "avg_ratio": sum(ratios) / len(ratios),
            "last_ratio": ratios[-1],
        }

    def _init_client(self) -> None:
        masked = (
            f"{self.current_key[:6]}...{self.current_key[-4:]}"
            if self.current_key
            else "None"
        )
        logging.info(f"Initializing GenAI client with key: {masked}")
        self.client = genai.Client(api_key=self.current_key)

    def rotate_key(self) -> bool:
        """Switch between primary ↔ secondary. Returns True if a switch occurred."""
        if self.secondary_key and self.current_key == self.primary_key:
            logging.warning("Primary key failed – switching to secondary key")
            self.current_key = self.secondary_key
            self._init_client()
            return True
        if self.primary_key and self.current_key == self.secondary_key:
            logging.warning("Secondary key failed – switching back to primary key")
            self.current_key = self.primary_key
            self._init_client()
            return True
        return False

    def count_tokens(self, model: str, contents: Any) -> int:
        """Accurate token count via the official API."""
        try:
            result = self.client.models.count_tokens(model=model, contents=contents)
            total = getattr(result, "total_tokens", None)
            if isinstance(total, int):
                return total
            if isinstance(total, str) and total.isdigit():
                return int(total)
            if isinstance(contents, str):
                return max(1, len(contents) // 4)
            return 500
        except Exception as e:
            logging.warning(f"count_tokens failed ({e}) – using rough estimate")
            if isinstance(contents, str):
                return max(1, len(contents) // 4)
            return 500  # safe fallback

    def current_tpm(self, model: str) -> int:
        if self.rate_limiter:
            return self.rate_limiter.current_tpm(model)
        else:
            return 0
    def current_rpm(self, model: str) -> int:
        if self.rate_limiter:
            return self.rate_limiter.current_rpm(model)
        else:
            return 0
    def current_rpd(self, model: str) -> int:
        if self.rate_limiter:
            return self.rate_limiter.current_rpd(model)
        else:
            return 0
    def list_models(self) -> list[str]:
        """List initialized models."""
        try:
            return self.rate_limiter.list_models()
        except Exception as e:
            logging.error(f"list_models failed: {e}")
            return []

    def generate_content(
        self,
        model: str,
        contents: Any,
        max_retries: int = 3,
        **kwargs,
    ):
        """
        Non-streaming generate_content with full rate-limit protection.

        On TPM pressure, compresses `contents` via PQDC (marvis.quantum.compression)
        and re-checks rather than blocking outright -- only falls back to a
        blocking sleep if pressure persists after compression.

        Returns the complete GenerateContentResponse object.
        """
        backoff = 4.0
        last_exception: Optional[Exception] = None
        compression_stats: Optional[Dict[str, Any]] = None

        for attempt in range(1, max_retries + 1):
            try:
                # Re-estimate every attempt: `contents` may have just been
                # compressed, and a stale pre-loop estimate would let a
                # retry burst straight past the TPM window (the loop used
                # to only check once, before the retry loop even started).
                estimated_tokens = self.count_tokens(model, contents)
                if not isinstance(estimated_tokens, int):
                    estimated_tokens = 500

                verdict = self.rate_limiter.check_and_wait(model, estimated_tokens=estimated_tokens)
                if verdict.action == "compress":
                    overflow = estimated_tokens / max(1, verdict.headroom or 1)
                    temperature = max(0.3, min(0.9, 1.0 / max(1.0, overflow)))
                    contents, compression_stats = compress_contents(contents, temperature=temperature)
                    compression_stats["temperature"] = temperature
                    self.record_compression(model, compression_stats, trigger="tpm")
                    logging.warning(
                        f"TPM pressure for {model}: compressed contents "
                        f"(ratio={compression_stats['ratio']:.2f}, temperature={temperature:.2f})"
                    )
                    estimated_tokens = self.count_tokens(model, contents)
                    if not isinstance(estimated_tokens, int):
                        estimated_tokens = 500
                    verdict = self.rate_limiter.check_and_wait(model, estimated_tokens=estimated_tokens)
                    if verdict.action == "compress":
                        # Still over even after compression -- fall back to
                        # the original blocking behaviour as a last resort.
                        self.rate_limiter.wait_for_tpm(model)

                response = self.client.models.generate_content(
                    model=model,
                    contents=contents,
                    **kwargs,
                )

                # Prefer real usage from the response; fall back to estimate
                tokens_used = estimated_tokens
                if hasattr(response, "usage_metadata") and response.usage_metadata:
                    um = response.usage_metadata
                    total_cnt = getattr(um, "total_token_count", None)
                    if isinstance(total_cnt, int):
                        tokens_used = total_cnt
                    elif isinstance(total_cnt, str) and total_cnt.isdigit():
                        tokens_used = int(total_cnt)

                # Record only after success
                self.rate_limiter.record_request(model, tokens_used=tokens_used)
                return response

            except Exception as e:
                last_exception = e
                logging.error(
                    f"Request failed (attempt {attempt}/{max_retries}) "
                    f"key=...{self.current_key[-4:] if self.current_key else '?'}: {e}"
                )

                # Key rotation first
                if self.rotate_key():
                    continue

                # Then exponential backoff
                if attempt < max_retries:
                    logging.warning(f"Backing off {backoff:.1f}s …")
                    time.sleep(backoff)
                    backoff = min(backoff * 2, 60.0)
                else:
                    break

        logging.error("All retries and keys exhausted")
        raise last_exception or RuntimeError("generate_content failed")


# ---------------------------------------------------------------------------
# Quick standalone test
# ---------------------------------------------------------------------------
# if __name__ == "__main__":
#     client = GenAIClient(rpm=15, tpm=250_000)   # adjust to your real limits

#     resp = client.generate_content(
#         model="gemini-3.1-flash-lite",
#         contents="Explain the difference between RPM, RPD and TPM in one short paragraph.",
#     )
#     print("\n=== Response ===")
#     print(resp.text)
#     print("\n=== Usage ===")
#     if hasattr(resp, "usage_metadata"):
#         print(resp.usage_metadata)