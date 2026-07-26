"""Route-level tests for source-lists + ingest (Part 5), plus a smoke test of
`list_ids` resolution on /api/v1/research/aggregate.

Follows the same pattern as TestResearchSessionEndpoints in test_main.py:
patches marvis.main's module-level stores with real stores pointed at a
throwaway db, since the app's persistence-disabled test configuration
(MARVIS_PERSIST=0) otherwise leaves these stores as None."""
import io
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from marvis.main import app

client = TestClient(app)

# Minimal valid 1x1 PNG.
TINY_PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753"
    "de0000000c4944415478da6360000002000155ffe5240000000049454e44ae42"
    "6082"
)


class TestSourceListRoutes(unittest.TestCase):
    def setUp(self):
        import marvis.main as main_module
        from marvis.knowledge.source_lists import SourceListStore

        self.db_path = "tests/test_source_list_routes.db"
        self._original = main_module.source_list_store
        main_module.source_list_store = SourceListStore(db_path=self.db_path)

    def tearDown(self):
        import marvis.main as main_module

        main_module.source_list_store = self._original
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_create_list_load_patch_delete(self):
        create_resp = client.post("/api/v1/source-lists", json={"label": "My List"})
        self.assertEqual(create_resp.status_code, 200)
        list_id = create_resp.json()["list_id"]

        list_resp = client.get("/api/v1/source-lists")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()), 1)

        get_resp = client.get(f"/api/v1/source-lists/{list_id}")
        self.assertEqual(get_resp.status_code, 200)
        self.assertEqual(get_resp.json()["label"], "My List")

        patch_resp = client.patch(f"/api/v1/source-lists/{list_id}", json={"label": "Renamed"})
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.json()["label"], "Renamed")

        add_resp = client.post(
            f"/api/v1/source-lists/{list_id}/entries",
            json={"url": "https://example.com/feed"},
        )
        self.assertEqual(add_resp.status_code, 200)
        self.assertIn("https://example.com/feed", add_resp.json()["urls"])

        update_entry_resp = client.patch(
            f"/api/v1/source-lists/{list_id}/entries",
            json={"url": "https://example.com/feed", "enabled": False},
        )
        self.assertEqual(update_entry_resp.status_code, 200)
        self.assertNotIn("https://example.com/feed", update_entry_resp.json()["urls"])

        remove_resp = client.request(
            "DELETE",
            f"/api/v1/source-lists/{list_id}/entries",
            json={"url": "https://example.com/feed"},
        )
        self.assertEqual(remove_resp.status_code, 200)
        self.assertEqual(remove_resp.json()["entries"], [])

        delete_resp = client.delete(f"/api/v1/source-lists/{list_id}")
        self.assertEqual(delete_resp.status_code, 200)
        self.assertEqual(client.get(f"/api/v1/source-lists/{list_id}").status_code, 404)

    def test_fork_seed_then_delete_seed_409s(self):
        import marvis.main as main_module

        seed = main_module.source_list_store.create_list("Seed List")
        # Promote to a seed row directly via the store's own machinery.
        main_module.source_list_store.seed_defaults({"Seed Two": ["https://example.com/a"]})
        seed_list = next(
            row for row in main_module.source_list_store.list_lists() if row["label"] == "Seed Two"
        )
        self.assertTrue(seed_list["is_seed"])

        fork_resp = client.post(
            f"/api/v1/source-lists/{seed_list['list_id']}/fork", json={"new_label": "My Fork"}
        )
        self.assertEqual(fork_resp.status_code, 200)
        forked = fork_resp.json()
        self.assertFalse(forked["is_seed"])
        self.assertEqual(forked["urls"], ["https://example.com/a"])

        delete_seed_resp = client.delete(f"/api/v1/source-lists/{seed_list['list_id']}")
        self.assertEqual(delete_seed_resp.status_code, 409)

        # The fork itself, not being a seed, deletes fine.
        delete_fork_resp = client.delete(f"/api/v1/source-lists/{forked['list_id']}")
        self.assertEqual(delete_fork_resp.status_code, 200)


class TestIngestRoutes(unittest.TestCase):
    def setUp(self):
        import tempfile

        import marvis.main as main_module
        from marvis.knowledge.ingest_store import IngestStore

        self.db_path = "tests/test_ingest_routes.db"
        self.data_dir = tempfile.mkdtemp(prefix="marvis-ingest-route-test-")
        self._original = main_module.ingest_store
        main_module.ingest_store = IngestStore(db_path=self.db_path, data_dir=self.data_dir)

    def tearDown(self):
        import shutil

        import marvis.main as main_module

        main_module.ingest_store = self._original
        if os.path.exists(self.db_path):
            os.remove(self.db_path)
        shutil.rmtree(self.data_dir, ignore_errors=True)

    def test_text_ingest_list_and_delete(self):
        create_resp = client.post(
            "/api/v1/ingest",
            data={"kind": "text", "text": "hello world", "title": "note"},
        )
        self.assertEqual(create_resp.status_code, 200)
        ingest_id = create_resp.json()["ingest_id"]

        list_resp = client.get("/api/v1/ingest")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()), 1)

        get_resp = client.get(f"/api/v1/ingest/{ingest_id}")
        self.assertEqual(get_resp.status_code, 200)
        self.assertEqual(get_resp.json()["body"], "hello world")

        delete_resp = client.delete(f"/api/v1/ingest/{ingest_id}")
        self.assertEqual(delete_resp.status_code, 200)
        self.assertEqual(client.get(f"/api/v1/ingest/{ingest_id}").status_code, 404)

    def test_image_upload_round_trips_bytes(self):
        create_resp = client.post(
            "/api/v1/ingest",
            data={"kind": "image", "title": "pixel"},
            files={"file": ("pixel.png", io.BytesIO(TINY_PNG), "image/png")},
        )
        self.assertEqual(create_resp.status_code, 200)
        ingest_id = create_resp.json()["ingest_id"]

        file_resp = client.get(f"/api/v1/ingest/{ingest_id}/file")
        self.assertEqual(file_resp.status_code, 200)
        self.assertEqual(file_resp.content, TINY_PNG)

    def test_dispatch_add_to_list(self):
        import marvis.main as main_module
        from marvis.knowledge.source_lists import SourceListStore
        from marvis.quantum.circuit_store import CircuitStore

        list_db_path = "tests/test_ingest_dispatch_lists.db"
        circuit_db_path = "tests/test_ingest_dispatch_circuits.db"
        original_source_list_store = main_module.source_list_store
        original_circuit_store = main_module.circuit_store
        main_module.source_list_store = SourceListStore(db_path=list_db_path)
        main_module.circuit_store = CircuitStore(db_path=circuit_db_path)
        try:
            target_list = main_module.source_list_store.create_list("Dispatch Target")
            create_resp = client.post(
                "/api/v1/ingest",
                data={"kind": "url", "url": "https://example.com/article"},
            )
            ingest_id = create_resp.json()["ingest_id"]

            dispatch_resp = client.post(
                f"/api/v1/ingest/{ingest_id}/dispatch",
                json={"action": "add_to_list", "list_id": target_list["list_id"]},
            )
            self.assertEqual(dispatch_resp.status_code, 200)
            self.assertIn("https://example.com/article", dispatch_resp.json()["urls"])

            seed_resp = client.post(
                f"/api/v1/ingest/{ingest_id}/dispatch", json={"action": "seed_circuit"}
            )
            self.assertEqual(seed_resp.status_code, 200)
            self.assertIn("circuit_id", seed_resp.json())
        finally:
            main_module.source_list_store = original_source_list_store
            main_module.circuit_store = original_circuit_store
            if os.path.exists(list_db_path):
                os.remove(list_db_path)
            if os.path.exists(circuit_db_path):
                os.remove(circuit_db_path)


class TestResearchAggregateListIds(unittest.TestCase):
    """Smoke test of the list_ids resolution code path -- exercises
    as_source_map() -> aggregate() merge without depending on network
    fetches actually succeeding."""

    def setUp(self):
        import marvis.main as main_module
        from marvis.knowledge.source_lists import SourceListStore

        self.db_path = "tests/test_aggregate_list_ids.db"
        self._original = main_module.source_list_store
        main_module.source_list_store = SourceListStore(db_path=self.db_path)

    def tearDown(self):
        import marvis.main as main_module

        main_module.source_list_store = self._original
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_aggregate_resolves_list_ids(self):
        import marvis.main as main_module

        created = main_module.source_list_store.create_list("Aggregate Target")
        main_module.source_list_store.add_entry(created["list_id"], "https://example.com/nonexistent")

        with patch(
            "marvis.api.routers.research.research_aggregator._fetch_text", return_value=None
        ):
            response = client.post(
                "/api/v1/research/aggregate",
                json={"list_ids": [created["list_id"]]},
            )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("groups", body)
        self.assertIn("per_list", body)

    def test_aggregate_requires_a_source_when_nothing_given(self):
        response = client.post("/api/v1/research/aggregate", json={})
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
