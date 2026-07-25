import unittest
import os
from marvis.quantum.reasoning_store import ReasoningStore
from marvis.quantum.reasoning import BranchState, QuantumMemory, ReasoningSnapshot


class TestReasoningStore(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_reasoning_store.db"
        self.store = ReasoningStore(db_path=self.db_path)

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_save_and_load_session(self):
        branches = [BranchState(branch_id="b1", hypothesis="A", confidence=0.7, evidence=["x"])]
        self.store.save_session("sess-1", step=2, branches=branches)

        loaded = self.store.load_sessions()
        self.assertIn("sess-1", loaded)
        self.assertEqual(loaded["sess-1"]["step"], 2)
        self.assertEqual(loaded["sess-1"]["branches"][0].branch_id, "b1")
        self.assertEqual(loaded["sess-1"]["branches"][0].evidence, ["x"])

    def test_save_session_upserts(self):
        branches = [BranchState(branch_id="b1", hypothesis="A")]
        self.store.save_session("sess-1", step=1, branches=branches)
        self.store.save_session("sess-1", step=2, branches=branches)

        loaded = self.store.load_sessions()
        self.assertEqual(len(loaded), 1)
        self.assertEqual(loaded["sess-1"]["step"], 2)

    def test_delete_session(self):
        self.store.save_session("sess-1", step=1, branches=[BranchState(branch_id="b1", hypothesis="A")])
        self.store.delete_session("sess-1")
        self.assertEqual(self.store.load_sessions(), {})

    def test_timeline_round_trip_preserves_tz_aware_datetime(self):
        memory = QuantumMemory(store=self.store)
        snap = memory.snapshot(step=1, branches=[BranchState(branch_id="b1", hypothesis="A")], entangled_state={})

        restored = self.store.load_timeline()
        self.assertEqual(len(restored), 1)
        self.assertIsNotNone(restored[0].created_at.tzinfo)
        self.assertEqual(restored[0].created_at, snap.created_at)

    def test_truncate_after_step_matches_quantum_memory_rewind_semantics(self):
        memory = QuantumMemory(store=self.store)
        memory.snapshot(step=1, branches=[BranchState(branch_id="b1", hypothesis="A")], entangled_state={})
        memory.snapshot(step=2, branches=[BranchState(branch_id="b1", hypothesis="A")], entangled_state={})
        memory.snapshot(step=3, branches=[BranchState(branch_id="b1", hypothesis="A")], entangled_state={})

        memory.rewind(2)

        restored = self.store.load_timeline()
        self.assertEqual([s.step for s in restored], [1, 2])

    def test_clear(self):
        self.store.save_session("sess-1", step=1, branches=[BranchState(branch_id="b1", hypothesis="A")])
        self.store.append_snapshot(
            ReasoningSnapshot(
                step=1, branches=[BranchState(branch_id="b1", hypothesis="A")], entangled_state={}
            )
        )
        self.store.clear()
        self.assertEqual(self.store.load_sessions(), {})
        self.assertEqual(self.store.load_timeline(), [])


if __name__ == "__main__":
    unittest.main()
