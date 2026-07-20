# tests/test_temporal.py
import unittest
from marvis.knowledge.temporal import TemporalSnapshotSystem

class TestTemporalSnapshotSystem(unittest.TestCase):
    def test_snapshot_and_rewind(self):
        system = TemporalSnapshotSystem()
        system.save_snapshot("state_1", {"wiki": "article_1"})
        system.save_snapshot("state_2", {"wiki": "article_2"})
        
        self.assertEqual(len(system.get_history()), 2)
        
        # Rewind to state_1
        restored = system.rewind_to("state_1")
        self.assertEqual(restored["wiki"], "article_1")
        self.assertEqual(len(system.get_history()), 1)
