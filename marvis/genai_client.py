import os
import time
import logging
from google import genai
from google.genai.errors import APIError

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")

class RateLimiter:
    """
    Handles request per minute (RPM) and request per day (RPD) rate limiting.
    """
    def __init__(self, rpm: int = 15, rpd_limits: dict = None):
        self.rpm = rpm
        self.rpd_limits = rpd_limits or {
            "gemma-4-31b-it": 1500,
            "gemma-4-27b-a4b": 1500,
            "gemini-flash-3.1-lite": 500,
            # Faster and more token-efficient than 3.1-lite; same RPD cap.
            "gemini-flash-3.5-lite": 500,
        }
        self.rpm_windows = {}  # model -> list of timestamps
        self.rpd_counts = {}   # model -> int (requests today)
        self.start_date = time.strftime("%Y-%m-%d")

    def _reset_rpd_if_new_day(self):
        current_date = time.strftime("%Y-%m-%d")
        if current_date != self.start_date:
            logging.info("New day detected. Resetting RPD counts.")
            self.rpd_counts = {}
            self.start_date = current_date

    def check_and_wait(self, model: str):
        self._reset_rpd_if_new_day()
        
        # Check RPD
        limit = self.rpd_limits.get(model, 1500)
        current_rpd = self.rpd_counts.get(model, 0)
        if current_rpd >= limit:
            raise ValueError(f"RPD limit of {limit} exceeded for model {model}")

        # Check RPM
        now = time.time()
        if model not in self.rpm_windows:
            self.rpm_windows[model] = []
        
        # Keep only timestamps in the last 60 seconds
        self.rpm_windows[model] = [t for t in self.rpm_windows[model] if now - t < 60]
        
        while len(self.rpm_windows[model]) >= self.rpm:
            sleep_time = 60 - (now - self.rpm_windows[model][0])
            if sleep_time > 0:
                logging.warning(f"RPM limit ({self.rpm}) reached for {model}. Sleeping for {sleep_time:.2f} seconds.")
                time.sleep(sleep_time)
            now = time.time()
            self.rpm_windows[model] = [t for t in self.rpm_windows[model] if now - t < 60]

    def record_request(self, model: str):
        now = time.time()
        if model not in self.rpm_windows:
            self.rpm_windows[model] = []
        self.rpm_windows[model].append(now)
        self.rpd_counts[model] = self.rpd_counts.get(model, 0) + 1
        logging.info(f"Request recorded for {model}. RPD count: {self.rpd_counts[model]}/{self.rpd_limits.get(model)}")


class GenAIClient:
    """
    Rate-limited Google GenAI client with key rotation fallback and retry backoff.
    """
    def __init__(self, primary_key: str = None, secondary_key: str = None, rpm: int = 15, rpd_limits: dict = None):
        self.primary_key = primary_key or os.environ.get("GEMINI_API_KEY")
        self.secondary_key = secondary_key or os.environ.get("GEMINI_API_KEY_SECONDARY")
        self.current_key = self.primary_key
        self.rate_limiter = RateLimiter(rpm=rpm, rpd_limits=rpd_limits)
        
        if not self.current_key:
            raise ValueError("No primary API key provided. Please set GEMINI_API_KEY or pass it.")
        
        self._init_client()

    def _init_client(self):
        # Mask the key for logging safely
        masked = self.current_key[:6] + "..." + self.current_key[-4:] if self.current_key else "None"
        logging.info(f"Initializing Client with key: {masked}")
        self.client = genai.Client(api_key=self.current_key)

    def rotate_key(self) -> bool:
        """
        Rotates to secondary key if primary is active and secondary is configured.
        Returns True if rotated successfully.
        """
        if self.secondary_key and self.current_key == self.primary_key:
            logging.warning("Primary key failed. Switching to secondary API key.")
            self.current_key = self.secondary_key
            self._init_client()
            return True
        elif self.primary_key and self.current_key == self.secondary_key:
            logging.warning("Secondary key failed/finished. Switching back to primary API key.")
            self.current_key = self.primary_key
            self._init_client()
            return True
        return False

    def generate_content(self, model: str, contents, **kwargs):
        """
        Call generate_content respecting RPM/RPD with retry and key rotation logic.
        """
        self.rate_limiter.check_and_wait(model)
        
        retries = 3
        backoff = 5.0  # Wait time in seconds
        
        while retries > 0:
            try:
                self.rate_limiter.record_request(model)
                response = self.client.models.generate_content(
                    model=model,
                    contents=contents,
                    **kwargs
                )
                return response
            except Exception as e:
                logging.error(f"Request failed using key ...{self.current_key[-4:] if self.current_key else 'None'}: {e}")
                
                # Check if we can fall back to secondary key
                if self.rotate_key():
                    logging.info("Retrying request with fallback key...")
                    continue
                
                # Otherwise, wait and retry
                retries -= 1
                if retries > 0:
                    logging.warning(f"Waiting {backoff} seconds before retrying...")
                    time.sleep(backoff)
                    backoff *= 2.0
                else:
                    logging.error("All retries and keys exhausted.")
                    raise e
