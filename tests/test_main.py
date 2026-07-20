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

if __name__ == "__main__":
    unittest.main()
