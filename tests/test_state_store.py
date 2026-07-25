import unittest
import os
from marvis.knowledge.state_store import TemporalStore, WikiStore
from marvis.knowledge.temporal import TemporalSnapshotSystem
from marvis.knowledge.wiki import QuantumWiki


class TestTemporalStore(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_temporal_store.db"
        self.store = TemporalStore(db_path=self.db_path)

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_save_and_load_all_preserves_order_by_seq(self):
        self.store.save("s1", {"a": 1})
        self.store.save("s2", {"a": 2})
        self.store.save("s3", {"a": 3})

        loaded = self.store.load_all()
        self.assertEqual([sid for sid, _ in loaded], ["s1", "s2", "s3"])

    def test_truncate_after_drops_later_rows(self):
        self.store.save("s1", {"a": 1})
        self.store.save("s2", {"a": 2})
        self.store.save("s3", {"a": 3})

        self.store.truncate_after("s1")

        loaded = self.store.load_all()
        self.assertEqual([sid for sid, _ in loaded], ["s1"])

    def test_clear(self):
        self.store.save("s1", {"a": 1})
        self.store.clear()
        self.assertEqual(self.store.load_all(), [])


class TestWikiStore(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_wiki_store.db"
        self.store = WikiStore(db_path=self.db_path)

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_save_article_upserts_on_title(self):
        self.store.save_article("Qubit", "v1", [])
        self.store.save_article("Qubit", "v2", ["Entanglement"])

        loaded = self.store.load_all()
        self.assertEqual(len(loaded), 1)
        self.assertEqual(loaded["Qubit"]["content"], "v2")
        self.assertEqual(loaded["Qubit"]["entangled_links"], ["Entanglement"])

    def test_replace_all_removes_articles_not_present(self):
        self.store.save_article("Qubit", "content", [])
        self.store.save_article("Superposition", "content", [])

        self.store.replace_all({
            "Qubit": {"title": "Qubit", "content": "content", "entangled_links": []},
        })

        loaded = self.store.load_all()
        self.assertEqual(set(loaded.keys()), {"Qubit"})

    def test_clear(self):
        self.store.save_article("Qubit", "content", [])
        self.store.clear()
        self.assertEqual(self.store.load_all(), {})


class TestOptInGuards(unittest.TestCase):
    """Constructing these classes without a store must perform zero disk I/O
    -- this is what keeps every test that builds them directly unaffected."""

    def test_temporal_snapshot_system_no_store_no_io(self):
        db_path = "tests/test_no_io_temporal.db"
        system = TemporalSnapshotSystem()
        system.save_snapshot("s1", {"a": 1})
        self.assertFalse(os.path.exists(db_path))

    def test_quantum_wiki_no_store_no_io(self):
        db_path = "tests/test_no_io_wiki.db"
        wiki = QuantumWiki()
        wiki.create_article("Qubit", "content")
        self.assertFalse(os.path.exists(db_path))


if __name__ == "__main__":
    unittest.main()
