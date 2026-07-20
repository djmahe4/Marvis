# tests/test_git_tree.py
import unittest
from unittest.mock import patch, MagicMock
from marvis.knowledge.git_tree import GitHubTreeTraverser

class TestGitHubTreeTraverser(unittest.TestCase):
    @patch("httpx.get")
    def test_traverse_and_extract_keywords(self, mock_get):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "tree": [
                {"path": "challenges/web/sql-injection/index.php", "type": "blob"},
                {"path": "challenges/pwn/buffer-overflow/exploit.py", "type": "blob"}
            ]
        }
        mock_get.return_value = mock_response
        
        traverser = GitHubTreeTraverser("owner", "repo")
        challenges = traverser.traverse("main")
        
        self.assertEqual(len(challenges), 2)
        # Check first challenge extraction
        self.assertEqual(challenges[0]["id"], "sql-injection")
        self.assertIn("web", challenges[0]["keywords"])
        self.assertIn("sql-injection", challenges[0]["keywords"])

    @patch("httpx.get")
    def test_traverse_cves(self, mock_get):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "tree": [
                {"path": "cves/2026/1xxx/CVE-2026-1234.json", "type": "blob"},
                {"path": "cves/2025/2xxx/CVE-2025-5678.json", "type": "blob"}
            ]
        }
        mock_get.return_value = mock_response
        
        traverser = GitHubTreeTraverser("CVEProject", "cvelistV5")
        cves = traverser.traverse_cves(year="2026", sha="main")
        
        self.assertEqual(len(cves), 1)
        self.assertEqual(cves[0]["id"], "CVE-2026-1234")
        self.assertIn("2026", cves[0]["keywords"])
        self.assertIn("1xxx", cves[0]["keywords"])


if __name__ == "__main__":
    unittest.main()
