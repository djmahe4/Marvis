import unittest
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

from marvis.main import app, wiki, temporal_system, orchestrator

client = TestClient(app)

class TestEndpoints(unittest.TestCase):
    def setUp(self):
        # Reset state
        wiki.articles.clear()
        wiki.create_article("Qubit", "Fundamental unit of quantum info.")
        wiki.create_article("Superposition", "Ability to exist in multiple states.")
        wiki.create_article("Entanglement", "State synchronization between qubits.")
        temporal_system._snapshots.clear()

    def test_get_wiki_no_query(self):
        response = client.get("/api/v1/wiki")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 3)

    def test_get_wiki_with_query(self):
        response = client.get("/api/v1/wiki?query=unit")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["title"], "Qubit")
        self.assertGreater(data[0]["score"], 0)

    def test_post_wiki(self):
        response = client.post("/api/v1/wiki", json={"title": "Test", "content": "Test content", "links": []})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["title"], "Test")
        # Snapshot should be saved
        history = temporal_system.get_history()
        self.assertEqual(len(history), 1)

    def test_knowledge_curator_fast_model_is_registered(self):
        agent = orchestrator.registry._agents["Knowledge Curator (Fast)"]
        self.assertEqual(agent.model, "gemini-flash-3.5-lite")
        self.assertEqual(agent.capabilities, {"search", "terminology", "wiki"})
        self.assertEqual(agent.requests_per_day, 500)

    def test_knowledge_curator_3_1_lite_still_registered(self):
        agent = orchestrator.registry._agents["Knowledge Curator"]
        self.assertEqual(agent.model, "gemini-flash-3.1-lite")
        self.assertEqual(agent.capabilities, {"search", "terminology", "wiki"})

    def test_wiki_capability_routing_alternates_between_both_models(self):
        # Both Knowledge Curator agents share "wiki"/"search"/"terminology";
        # selection should round-robin between them so requests split load
        # instead of one model's RPD budget being exhausted while the other
        # sits idle. Reset the shared registry's round-robin cursor first --
        # `orchestrator` is a module-level singleton, so its position could
        # be non-zero depending on what other tests ran before this one.
        orchestrator.registry._capability_cursor["wiki"] = 0
        models_seen = [orchestrator.registry.select_by_capability("wiki").model for _ in range(4)]
        self.assertEqual(
            models_seen,
            ["gemini-flash-3.5-lite", "gemini-flash-3.1-lite", "gemini-flash-3.5-lite", "gemini-flash-3.1-lite"],
        )

    def test_research_scout_still_uses_3_1_lite(self):
        # Research Scout's capability set ("research") doesn't overlap with
        # either Knowledge Curator agent, so it must be unaffected and
        # always resolve to the same single match.
        for _ in range(3):
            selected = orchestrator.registry.select_by_capability("research")
            self.assertEqual(selected.name, "Research Scout")
            self.assertEqual(selected.model, "gemini-flash-3.1-lite")

    def test_analyze_research_requires_urls_or_topic(self):
        response = client.post("/api/v1/research/analyze", json={})
        self.assertEqual(response.status_code, 400)

    @patch("marvis.main.orchestrator.genai_client.generate_content")
    def test_analyze_research_uses_reasoning_config_branch_count(self, mock_generate_content):
        mock_generate_content.return_value = MagicMock(text="synthesis")

        response = client.post(
            "/api/v1/research/analyze",
            json={
                "urls": ["https://example.com/a", "https://example.com/b"],
                "topic": "phishing trends",
                "reasoning_config": {"branches": 2, "entanglement_strength": 0.4},
            },
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("session_id", data)
        self.assertIn("task_id", data)
        self.assertEqual(len(data["branches"]), 2)
        # Base confidence 0.5 + configured entanglement_strength 0.4
        for branch in data["branches"]:
            self.assertAlmostEqual(branch["confidence"], 0.9)

    def test_compile_circuit_derives_reasoning_config(self):
        response = client.post(
            "/api/v1/circuit/compile",
            json={"circuit": [["H"], ["CNOT"], ["X"]]},
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["branches"], 1)
        self.assertEqual(data["entanglement_strength"], 0.25)
        self.assertTrue(data["invert"])
        self.assertEqual(data["reasoning_depth"], 1)

    def test_research_default_sources_includes_newsletters_repo(self):
        response = client.get("/api/v1/research/default-sources")
        self.assertEqual(response.status_code, 200)
        self.assertIn("TalEliyahu/awesome-security-newsletters", response.json())

    def test_research_aggregate_rejects_unknown_source_label(self):
        response = client.post(
            "/api/v1/research/aggregate",
            json={"use_default": True, "source_label": "not-a-real-list"},
        )
        self.assertEqual(response.status_code, 400)

    @patch("marvis.knowledge.research.httpx.get")
    def test_research_aggregate_runs_single_labeled_source_only(self, mock_get):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.text = "https://example-blog.test/post-1\n"
        mock_get.return_value = mock_response

        response = client.post(
            "/api/v1/research/aggregate",
            json={"use_default": True, "source_label": "mr-r3b00t/cyber_rss", "persist": False},
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("example-blog.test", data["groups"])
        # Only the one requested list's raw file should have been fetched, not all six.
        self.assertEqual(mock_get.call_count, 1)

    @patch("marvis.knowledge.cve.httpx.get")
    def test_get_cve(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {"id": "CVE-2026-0001"}
        mock_get.return_value = mock_resp

        response = client.get("/api/v1/cve/CVE-2026-0001")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["id"], "CVE-2026-0001")

    def test_timeline_rewind(self):
        client.post("/api/v1/wiki", json={"title": "Test1", "content": "Content1", "links": []})
        history = temporal_system.get_history()
        state_id = history[0]["state_id"]
        
        client.post("/api/v1/wiki", json={"title": "Test2", "content": "Content2", "links": []})
        
        response = client.post("/api/v1/timeline/rewind", json={"state_id": state_id})
        self.assertEqual(response.status_code, 200)
        
        wiki_response = client.get("/api/v1/wiki")
        titles = [a["title"] for a in wiki_response.json()]
        self.assertIn("Test1", titles)
        self.assertNotIn("Test2", titles)

    @patch("marvis.main.orchestrator.genai_client.generate_content")
    def test_search(self, mock_generate_content):
        mock_resp = MagicMock()
        mock_resp.text = "Mocked search result"
        mock_generate_content.return_value = mock_resp

        response = client.get("/api/v1/search?query=test")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["result"], "Mocked search result")

    @patch("marvis.knowledge.git_tree.httpx.get")
    def test_git_traverse(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "tree": [
                {"path": "challenges/web/challenge1/vuln.py", "type": "blob", "sha": "123"},
                {"path": "challenges/web/challenge1/README.md", "type": "blob", "sha": "124"}
            ]
        }
        mock_get.return_value = mock_resp
        
        response = client.post("/api/v1/git/traverse", json={"owner": "test", "repo": "test", "sha": "main"})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(len(response.json()) > 0)

    @patch("marvis.knowledge.git_tree.httpx.get")
    def test_git_search(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "tree": [
                {"path": "challenges/web/challenge2/vuln.py", "type": "blob", "sha": "123"},
                {"path": "challenges/web/challenge2/README.md", "type": "blob", "sha": "124"}
            ]
        }
        mock_get.return_value = mock_resp
        
        client.post("/api/v1/git/traverse", json={"owner": "test", "repo": "test", "sha": "main"})
        response = client.get("/api/v1/git/search?query=challenge2")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(len(response.json()) > 0)

    def test_diff_parse(self):
        diff = "--- a/test.py\n+++ b/test.py\n@@ -1,1 +1,1 @@\n-old\n+new\n"
        response = client.post("/api/v1/diff/parse", json={"raw_diff": diff})
        self.assertEqual(response.status_code, 200)
        self.assertIn("added_lines", response.json()[0])

    @patch("marvis.knowledge.git_tree.httpx.get")
    def test_git_traverse_year(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "tree": [
                {"path": "cves/2026/1xxx/CVE-2026-1234.json", "type": "blob", "sha": "123"},
                {"path": "cves/2025/1xxx/CVE-2025-5678.json", "type": "blob", "sha": "124"}
            ]
        }
        mock_get.return_value = mock_resp
        
        response = client.post("/api/v1/git/traverse", json={
            "owner": "test",
            "repo": "test",
            "sha": "main",
            "year": "2026"
        })
        self.assertEqual(response.status_code, 200)
        results = response.json()
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], "CVE-2026-1234")

    @patch("marvis.knowledge.cve.CVEFetcher.fetch_cve")
    @patch("marvis.knowledge.cve_context_extractor.httpx.get")
    def test_get_cve_context(self, mock_get, mock_fetch):
        mock_fetch.return_value = {
            "containers": {
                "cna": {
                    "descriptions": [{"value": "Vulnerability description"}],
                    "references": [{"url": "https://github.com/owner/repo/commit/12345"}]
                }
            }
        }
        
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.text = (
            "+++ b/src/vuln.py\n"
            "-old_code\n"
            "+new_code\n"
        )
        mock_get.return_value = mock_resp
        
        response = client.get("/api/v1/cve/CVE-2026-9999/context")
        self.assertEqual(response.status_code, 200)
        res = response.json()
        self.assertEqual(res["cve_id"], "CVE-2026-9999")
        self.assertEqual(res["description"], "Vulnerability description")
        self.assertEqual(len(res["diffs"]), 1)

class TestResearchSessionEndpoints(unittest.TestCase):
    """Sessions/clusters are DB-only (no in-memory mirror), so these tests
    patch marvis.main's module-level session_store/cluster_store with real
    stores pointed at a throwaway db, rather than relying on the app's
    normal persistence-disabled test configuration."""

    def setUp(self):
        import os
        import marvis.main as main_module
        from marvis.knowledge.sessions import ResearchSessionStore, ClusterStore

        self.db_path = "tests/test_session_endpoints.db"
        self._original_session_store = main_module.session_store
        self._original_cluster_store = main_module.cluster_store
        main_module.session_store = ResearchSessionStore(db_path=self.db_path)
        main_module.cluster_store = ClusterStore(db_path=self.db_path)

    def tearDown(self):
        import os
        import marvis.main as main_module

        main_module.session_store = self._original_session_store
        main_module.cluster_store = self._original_cluster_store
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_create_list_load_session(self):
        create_resp = client.post("/api/v1/research/sessions", json={"name": "My Session"})
        self.assertEqual(create_resp.status_code, 200)
        session_id = create_resp.json()["session_id"]

        list_resp = client.get("/api/v1/research/sessions")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()), 1)

        load_resp = client.get(f"/api/v1/research/sessions/{session_id}")
        self.assertEqual(load_resp.status_code, 200)
        self.assertEqual(load_resp.json()["name"], "My Session")

    def test_load_unknown_session_404(self):
        response = client.get("/api/v1/research/sessions/does-not-exist")
        self.assertEqual(response.status_code, 404)

    def test_update_session_partial(self):
        session_id = client.post("/api/v1/research/sessions", json={"name": "S"}).json()["session_id"]
        response = client.put(
            f"/api/v1/research/sessions/{session_id}",
            json={"custom_result": {"unique": 4}},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["custom_result"], {"unique": 4})
        self.assertEqual(response.json()["name"], "S")

    def test_delete_session(self):
        session_id = client.post("/api/v1/research/sessions", json={"name": "S"}).json()["session_id"]
        response = client.delete(f"/api/v1/research/sessions/{session_id}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(client.get(f"/api/v1/research/sessions/{session_id}").status_code, 404)

    def test_save_and_delete_step(self):
        session_id = client.post("/api/v1/research/sessions", json={"name": "S"}).json()["session_id"]
        save_resp = client.post(
            f"/api/v1/research/sessions/{session_id}/steps",
            json={"source_label": "mr-r3b00t/cyber_rss", "result": {"unique": 3}},
        )
        self.assertEqual(save_resp.status_code, 200)
        self.assertEqual(save_resp.json()["step_order"], ["mr-r3b00t/cyber_rss"])

        delete_resp = client.delete(f"/api/v1/research/sessions/{session_id}/steps/mr-r3b00t/cyber_rss")
        self.assertEqual(delete_resp.status_code, 200)
        self.assertEqual(delete_resp.json()["step_order"], [])

    def test_aggregate_autosaves_step_when_session_id_provided(self):
        session_id = client.post("/api/v1/research/sessions", json={"name": "S"}).json()["session_id"]
        with patch("marvis.knowledge.research.httpx.get") as mock_get:
            mock_response = MagicMock()
            mock_response.status_code = 200
            mock_response.text = "https://example-blog.test/post-1\n"
            mock_get.return_value = mock_response

            response = client.post(
                "/api/v1/research/aggregate",
                json={
                    "use_default": True,
                    "source_label": "mr-r3b00t/cyber_rss",
                    "session_id": session_id,
                    "persist": False,
                },
            )
        self.assertEqual(response.status_code, 200)

        loaded = client.get(f"/api/v1/research/sessions/{session_id}").json()
        self.assertEqual(loaded["step_order"], ["mr-r3b00t/cyber_rss"])
        self.assertIn("example-blog.test", loaded["step_results"]["mr-r3b00t/cyber_rss"]["groups"])

    def test_cluster_crud_and_membership(self):
        session_id = client.post("/api/v1/research/sessions", json={"name": "S"}).json()["session_id"]
        cluster_resp = client.post(
            f"/api/v1/research/sessions/{session_id}/clusters", json={"name": "Red Team"}
        )
        self.assertEqual(cluster_resp.status_code, 200)
        cluster_id = cluster_resp.json()["cluster_id"]

        list_resp = client.get(f"/api/v1/research/sessions/{session_id}/clusters")
        self.assertEqual(len(list_resp.json()), 1)

        add_resp = client.post(
            f"/api/v1/research/clusters/{cluster_id}/members",
            json={"item_value": "https://x/y", "item_kind": "url"},
        )
        self.assertEqual(add_resp.status_code, 200)
        self.assertEqual(len(add_resp.json()["members"]), 1)

        rename_resp = client.patch(f"/api/v1/research/clusters/{cluster_id}", json={"name": "Renamed"})
        self.assertEqual(rename_resp.json()["name"], "Renamed")

        remove_resp = client.delete(
            f"/api/v1/research/clusters/{cluster_id}/members", params={"item_value": "https://x/y"}
        )
        self.assertEqual(remove_resp.json()["members"], [])

        delete_resp = client.delete(f"/api/v1/research/clusters/{cluster_id}")
        self.assertEqual(delete_resp.status_code, 200)

    def test_add_member_to_unknown_cluster_404(self):
        response = client.post(
            "/api/v1/research/clusters/does-not-exist/members",
            json={"item_value": "https://x/y"},
        )
        self.assertEqual(response.status_code, 404)

    def test_move_member_between_clusters(self):
        session_id = client.post("/api/v1/research/sessions", json={"name": "S"}).json()["session_id"]
        a = client.post(f"/api/v1/research/sessions/{session_id}/clusters", json={"name": "A"}).json()
        b = client.post(f"/api/v1/research/sessions/{session_id}/clusters", json={"name": "B"}).json()
        client.post(f"/api/v1/research/clusters/{a['cluster_id']}/members", json={"item_value": "https://x/y"})

        move_resp = client.post(
            f"/api/v1/research/clusters/{b['cluster_id']}/members",
            json={"item_value": "https://x/y", "from_cluster_id": a["cluster_id"]},
        )
        self.assertEqual(move_resp.status_code, 200)
        self.assertEqual(len(move_resp.json()["members"]), 1)

        a_after = client.get(f"/api/v1/research/sessions/{session_id}/clusters").json()
        a_cluster = [c for c in a_after if c["cluster_id"] == a["cluster_id"]][0]
        self.assertEqual(a_cluster["members"], [])


class TestListTasksEndpoint(unittest.TestCase):
    def test_list_tasks_returns_all_known_tasks(self):
        response = client.get("/api/v1/tasks")
        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.json(), list)


if __name__ == "__main__":
    unittest.main()
