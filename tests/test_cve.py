# tests/test_cve.py
import unittest
from unittest.mock import patch, MagicMock
from marvis.knowledge.cve import CVEFetcher

class TestCVEFetcher(unittest.TestCase):
    @patch("httpx.get")
    def test_fetch_cve(self, mock_get):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"cveMetadata": {"cveId": "CVE-2026-1234"}}
        mock_get.return_value = mock_response
        
        fetcher = CVEFetcher()
        cve = fetcher.fetch_cve("CVE-2026-1234")
        self.assertEqual(cve["cveMetadata"]["cveId"], "CVE-2026-1234")
