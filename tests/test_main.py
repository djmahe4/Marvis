import unittest
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

from marvis.main import app, wiki, temporal_system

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

if __name__ == "__main__":
    unittest.main()
