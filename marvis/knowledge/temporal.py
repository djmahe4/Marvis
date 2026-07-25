# marvis/knowledge/temporal.py
from dataclasses import dataclass
from typing import Any
import copy

@dataclass
class Snapshot:
    state_id: str
    data: dict[str, Any]

class TemporalSnapshotSystem:
    def __init__(self, store: Any | None = None):
        self._snapshots: list[Snapshot] = []
        self._store = store

    def save_snapshot(self, state_id: str, data: dict[str, Any]) -> None:
        self._snapshots.append(Snapshot(state_id=state_id, data=data))
        if self._store is not None:
            self._store.save(state_id, data)

    def get_history(self) -> list[dict[str, Any]]:
        return [{"state_id": s.state_id, "data": s.data} for s in self._snapshots]

    def rewind_to(self, state_id: str) -> dict[str, Any]:
        for idx, snap in enumerate(self._snapshots):
            if snap.state_id == state_id:
                self._snapshots = self._snapshots[:idx + 1]
                if self._store is not None:
                    self._store.truncate_after(state_id)
                return copy.deepcopy(snap.data)
        raise ValueError(f"State {state_id} not found")
