# marvis/knowledge/temporal.py
from dataclasses import dataclass
from typing import Any
import copy

@dataclass
class Snapshot:
    state_id: str
    data: dict[str, Any]

class TemporalSnapshotSystem:
    def __init__(self):
        self._snapshots: list[Snapshot] = []

    def save_snapshot(self, state_id: str, data: dict[str, Any]) -> None:
        self._snapshots.append(Snapshot(state_id=state_id, data=data))

    def get_history(self) -> list[dict[str, Any]]:
        return [{"state_id": s.state_id, "data": s.data} for s in self._snapshots]

    def rewind_to(self, state_id: str) -> dict[str, Any]:
        for idx, snap in enumerate(self._snapshots):
            if snap.state_id == state_id:
                self._snapshots = self._snapshots[:idx + 1]
                return copy.deepcopy(snap.data)
        raise ValueError(f"State {state_id} not found")
