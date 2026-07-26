import unittest
from unittest.mock import patch, MagicMock
from marvis.knowledge.research import BlogResearchAggregator, DEFAULT_SOURCE_LISTS


class TestBlogResearchAggregator(unittest.TestCase):
    @patch("httpx.get")
    def test_aggregate_dedupes_and_groups_by_domain(self, mock_get):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.text = (
            "* [Krebs on Security](https://krebsonsecurity.com/)\n"
            "* [Krebs on Security again](https://krebsonsecurity.com/)\n"
            "* [Schneier](https://www.schneier.com/blog/)\n"
        )
        mock_get.return_value = mock_response

        aggregator = BlogResearchAggregator()
        result = aggregator.aggregate(
            ["https://raw.githubusercontent.com/example/list/main/README.md"]
        )

        self.assertEqual(result["total"], 3)
        self.assertEqual(result["unique"], 2)
        self.assertIn("krebsonsecurity.com", result["groups"])
        self.assertEqual(len(result["groups"]["krebsonsecurity.com"]), 1)
        self.assertIn("schneier.com", result["groups"])

    @patch("httpx.get")
    def test_aggregate_applies_domain_filter(self, mock_get):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.text = (
            "https://medium.com/@author/post-1\n"
            "https://example.io/blog/post-2\n"
        )
        mock_get.return_value = mock_response

        aggregator = BlogResearchAggregator()
        result = aggregator.aggregate(
            ["https://raw.githubusercontent.com/example/list/main/README.md"],
            filter_domain="medium.com",
        )

        self.assertEqual(result["unique"], 1)
        self.assertIn("medium.com", result["groups"])
        self.assertNotIn("example.io", result["groups"])

    @patch("httpx.get")
    def test_aggregate_handles_fetch_failure(self, mock_get):
        mock_response = MagicMock()
        mock_response.status_code = 404
        mock_get.return_value = mock_response

        aggregator = BlogResearchAggregator()
        result = aggregator.aggregate(["https://raw.githubusercontent.com/example/missing/README.md"])

        self.assertEqual(result["total"], 0)
        self.assertEqual(result["unique"], 0)
        self.assertEqual(result["groups"], {})

    @patch("httpx.get")
    def test_aggregate_resolves_rss_feed_entries(self, mock_get):
        list_response = MagicMock()
        list_response.status_code = 200
        list_response.text = "- [Some Feed](https://blog.example.com/feed/)\n"

        feed_response = MagicMock()
        feed_response.status_code = 200
        feed_response.text = """<?xml version="1.0"?>
        <rss version="2.0"><channel>
        <item><title>Post One</title><link>https://blog.example.com/post-1</link><pubDate>Mon, 01 Jan 2026 00:00:00 GMT</pubDate></item>
        <item><title>Post Two</title><link>https://blog.example.com/post-2</link><pubDate>Tue, 02 Jan 2026 00:00:00 GMT</pubDate></item>
        </channel></rss>"""

        mock_get.side_effect = [list_response, feed_response]

        aggregator = BlogResearchAggregator()
        result = aggregator.aggregate(
            ["https://raw.githubusercontent.com/example/list/main/README.md"]
        )

        self.assertIn("https://blog.example.com/feed/", result["feed_entries"])
        entries = result["feed_entries"]["https://blog.example.com/feed/"]
        self.assertEqual(len(entries), 2)
        self.assertEqual(entries[0]["title"], "Post One")
        self.assertIn("blog.example.com", result["groups"])
        self.assertIn("https://blog.example.com/post-1", result["groups"]["blog.example.com"])

    @patch("httpx.get")
    def test_aggregate_correlates_domains_across_labeled_lists(self, mock_get):
        list_a_response = MagicMock()
        list_a_response.status_code = 200
        list_a_response.text = "https://krebsonsecurity.com/\n"

        list_b_response = MagicMock()
        list_b_response.status_code = 200
        list_b_response.text = "https://krebsonsecurity.com/ https://only-in-b.example/\n"

        mock_get.side_effect = [list_a_response, list_b_response]

        aggregator = BlogResearchAggregator()
        result = aggregator.aggregate(
            {
                "list-a": ["https://raw.githubusercontent.com/example/a/README.md"],
                "list-b": ["https://raw.githubusercontent.com/example/b/README.md"],
            }
        )

        self.assertIn("krebsonsecurity.com", result["correlated_domains"])
        self.assertEqual(
            sorted(result["correlated_domains"]["krebsonsecurity.com"]), ["list-a", "list-b"]
        )
        self.assertNotIn("only-in-b.example", result["correlated_domains"])

    def test_default_source_lists_cover_all_curated_repos(self):
        self.assertEqual(
            set(DEFAULT_SOURCE_LISTS.keys()),
            {
                "netbiosX/CyberSec-Blogs",
                "iNadeemDev/cyber-threat-intel-rss-feeds",
                "muchdogesec/awesome_threat_intel_blogs",
                "mr-r3b00t/cyber_rss",
                "lwkb808/allinfosecnews_sources",
                "TalEliyahu/awesome-security-newsletters",
                'bro256/Awesome-PQC-Resources',
                'qtonicquantum/awesome-pqc',
                'veorq/awesome-post-quantum'
            },
        )
        for urls in DEFAULT_SOURCE_LISTS.values():
            self.assertTrue(len(urls) > 0)
            for url in urls:
                self.assertTrue(url.startswith("https://raw.githubusercontent.com/"))


if __name__ == "__main__":
    unittest.main()
