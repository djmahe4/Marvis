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
