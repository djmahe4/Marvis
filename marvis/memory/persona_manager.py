import copy
import json
import os
from pathlib import Path
from typing import Any, Dict, List


DEFAULT_PROFILE: Dict[str, Any] = {
    "interests": [],
    "learning_style": {
        "depth": "deep_analogies",
        "pace": "balanced",
    },
    "analogies": {
        "domains": ["quantum", "dfir", "cs"],
    },
    "ocd_preferences": {
        "gentle_grounding": True,
    },
}


class PersonaManager:
    """Manages user persona profile with atomic JSON storage."""

    def __init__(self, storage_path: str = ".user_persona.json"):
        self.storage_path = Path(storage_path)
        self._profile: Dict[str, Any] = self._load_profile()

    def _load_profile(self) -> Dict[str, Any]:
        if self.storage_path.exists():
            try:
                with open(self.storage_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    profile = copy.deepcopy(DEFAULT_PROFILE)
                    profile.update(data)
                    return profile
            except Exception:
                pass
        profile = copy.deepcopy(DEFAULT_PROFILE)
        self._save_profile(profile)
        return profile

    def _save_profile(self, profile: Dict[str, Any]) -> None:
        if self.storage_path.parent:
            self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self.storage_path.with_suffix(f"{self.storage_path.suffix}.tmp")
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(profile, f, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, self.storage_path)
        self._profile = profile

    def get_profile(self) -> Dict[str, Any]:
        return copy.deepcopy(self._profile)

    def update_interests(self, interests: List[str]) -> None:
        profile = copy.deepcopy(self._profile)
        profile["interests"] = list(interests)
        self._save_profile(profile)

    def set_learning_style(self, depth: str, pace: str) -> None:
        profile = copy.deepcopy(self._profile)
        profile["learning_style"] = {
            "depth": depth,
            "pace": pace,
        }
        self._save_profile(profile)
