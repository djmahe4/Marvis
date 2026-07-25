import unittest
import os
from marvis.knowledge.sessions import ResearchSessionStore, ClusterStore


class TestResearchSessionStore(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_sessions.db"
        self.store = ResearchSessionStore(db_path=self.db_path)

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_create_load_round_trip(self):
        created = self.store.create_session("My Session", reasoning_config={"branches": 2})
        loaded = self.store.load_session(created["session_id"])
        self.assertEqual(loaded["name"], "My Session")
        self.assertEqual(loaded["reasoning_config"], {"branches": 2})
        self.assertEqual(loaded["step_order"], [])
        self.assertEqual(loaded["clusters"], [])

    def test_load_unknown_session_returns_none(self):
        self.assertIsNone(self.store.load_session("does-not-exist"))

    def test_list_sessions_returns_summaries_only(self):
        self.store.create_session("Session A")
        rows = self.store.list_sessions()
        self.assertEqual(len(rows), 1)
        self.assertIn("step_count", rows[0])
        self.assertIn("cluster_count", rows[0])
        self.assertNotIn("custom_result", rows[0])

    def test_save_step_upserts_on_rerun(self):
        session = self.store.create_session("S")
        sid = session["session_id"]
        self.store.save_step(sid, "mr-r3b00t/cyber_rss", 0, {"unique": 5})
        self.store.save_step(sid, "mr-r3b00t/cyber_rss", 0, {"unique": 9})

        loaded = self.store.load_session(sid)
        self.assertEqual(loaded["step_order"], ["mr-r3b00t/cyber_rss"])
        self.assertEqual(loaded["step_results"]["mr-r3b00t/cyber_rss"]["unique"], 9)

    def test_step_order_follows_step_index_not_insertion_order(self):
        session = self.store.create_session("S")
        sid = session["session_id"]
        self.store.save_step(sid, "second", 1, {"unique": 1})
        self.store.save_step(sid, "first", 0, {"unique": 2})

        loaded = self.store.load_session(sid)
        self.assertEqual(loaded["step_order"], ["first", "second"])

    def test_update_session_partial_update(self):
        session = self.store.create_session("S")
        sid = session["session_id"]
        self.store.update_session(sid, custom_result={"unique": 3})
        loaded = self.store.load_session(sid)
        self.assertEqual(loaded["custom_result"], {"unique": 3})
        self.assertEqual(loaded["name"], "S")  # untouched

    def test_delete_session_cascades_steps_and_clusters(self):
        session = self.store.create_session("S")
        sid = session["session_id"]
        self.store.save_step(sid, "label", 0, {"unique": 1})

        clusters = ClusterStore(db_path=self.db_path)
        cluster = clusters.create_cluster(sid, "Red Team")
        clusters.add_member(cluster["cluster_id"], "https://x/y")

        self.store.delete_session(sid)

        self.assertIsNone(self.store.load_session(sid))
        self.assertEqual(clusters.list_clusters(sid), [])


class TestClusterStore(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_clusters.db"
        self.sessions = ResearchSessionStore(db_path=self.db_path)
        self.clusters = ClusterStore(db_path=self.db_path)
        self.session_id = self.sessions.create_session("S")["session_id"]

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_add_member_is_idempotent(self):
        cluster = self.clusters.create_cluster(self.session_id, "Red Team")
        self.clusters.add_member(cluster["cluster_id"], "https://x/y", item_kind="url")
        result = self.clusters.add_member(cluster["cluster_id"], "https://x/y", item_kind="url")
        self.assertEqual(len(result["members"]), 1)

    def test_move_member_leaves_exactly_one_membership(self):
        a = self.clusters.create_cluster(self.session_id, "A")
        b = self.clusters.create_cluster(self.session_id, "B")
        self.clusters.add_member(a["cluster_id"], "https://x/y")

        self.clusters.move_member(a["cluster_id"], b["cluster_id"], "https://x/y")

        a_after = [c for c in self.clusters.list_clusters(self.session_id) if c["cluster_id"] == a["cluster_id"]][0]
        b_after = [c for c in self.clusters.list_clusters(self.session_id) if c["cluster_id"] == b["cluster_id"]][0]
        self.assertEqual(a_after["members"], [])
        self.assertEqual(len(b_after["members"]), 1)

    def test_remove_member(self):
        cluster = self.clusters.create_cluster(self.session_id, "A")
        self.clusters.add_member(cluster["cluster_id"], "https://x/y")
        result = self.clusters.remove_member(cluster["cluster_id"], "https://x/y")
        self.assertEqual(result["members"], [])

    def test_delete_cluster_removes_members(self):
        cluster = self.clusters.create_cluster(self.session_id, "A")
        self.clusters.add_member(cluster["cluster_id"], "https://x/y")
        self.clusters.delete_cluster(cluster["cluster_id"])
        self.assertEqual(self.clusters.list_clusters(self.session_id), [])


if __name__ == "__main__":
    unittest.main()
