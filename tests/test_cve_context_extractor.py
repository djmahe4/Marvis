import unittest
from unittest.mock import patch, MagicMock
from marvis.knowledge.cve_context_extractor import CVEContextExtractor

class TestCVEContextExtractor(unittest.TestCase):
    @patch("marvis.knowledge.cve.CVEFetcher.fetch_cve")
    @patch("httpx.get")
    def test_extract_context_success(self, mock_get, mock_fetch):
        # 1. Setup mock CVE record
        mock_fetch.return_value = {
            "containers": {
                "cna": {
                    "descriptions": [{"value": "Sample SQL injection vulnerability."}],
                    "references": [
                        {"url": "https://github.com/test/repo/commit/abcd123"},
                        {"url": "https://github.com/test/repo/commit/efgh456"}
                    ]
                }
            }
        }
        
        # 2. Setup mock HTTP response for diff retrievals
        mock_diff_response = MagicMock()
        mock_diff_response.status_code = 200
        mock_diff_response.text = (
            "+++ b/src/vuln.py\n"
            "-query = 'SELECT * FROM users WHERE id = ' + user_id\n"
            "+query = 'SELECT * FROM users WHERE id = %s' % user_id\n"
        )
        mock_get.return_value = mock_diff_response
        
        extractor = CVEContextExtractor()
        context = extractor.extract_context("CVE-2026-9999")
        
        self.assertEqual(context["cve_id"], "CVE-2026-9999")
        self.assertEqual(context["description"], "Sample SQL injection vulnerability.")
        self.assertEqual(len(context["commit_urls"]), 2)
        self.assertEqual(len(context["diffs"]), 2)
        
        # Validate first diff parsed files
        first_diff = context["diffs"][0]
        self.assertEqual(first_diff["files"][0]["file"], "src/vuln.py")
        self.assertIn("SELECT * FROM users WHERE id = %s", first_diff["files"][0]["added_lines"][0])


if __name__ == "__main__":
    unittest.main()
