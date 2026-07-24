import unittest
from unittest.mock import patch, MagicMock
from marvis.knowledge.scraper import SiteScraper


HOMEPAGE_HTML = """
<html><body>
<nav><a href="/about">About</a><a href="/tag/red-team">Red Team</a></nav>
<main>
  <a href="/2026/01/01/deep-dive-into-lateral-movement">Deep Dive Into Lateral Movement Techniques</a>
  <a href="/2026/01/02/phishing-kit-analysis">Analyzing a New Phishing Kit In The Wild</a>
  <a href="#">Skip</a>
  <a href="/subscribe">Subscribe to our newsletter</a>
</main>
<footer><a href="/contact">Contact</a></footer>
</body></html>
"""

POST_HTML = """
<html><head><title>Deep Dive Into Lateral Movement Techniques</title></head>
<body>
<nav>Navigation</nav>
<article>
  <h1>Deep Dive Into Lateral Movement Techniques</h1>
  <p>Attackers commonly pivot through internal networks using stolen credentials.</p>
  <p>This post walks through detection strategies for common lateral movement patterns.</p>
</article>
<footer>Footer text</footer>
</body></html>
"""


class TestSiteScraper(unittest.TestCase):
    def _mock_response(self, status_code=200, text=""):
        response = MagicMock()
        response.status_code = status_code
        response.text = text
        return response

    @patch("marvis.knowledge.scraper.httpx.get")
    def test_discover_posts_filters_nav_and_short_links(self, mock_get):
        def side_effect(url, **kwargs):
            if "robots.txt" in url:
                return self._mock_response(404)
            return self._mock_response(200, HOMEPAGE_HTML)

        mock_get.side_effect = side_effect

        scraper = SiteScraper(min_delay=0)
        posts = scraper.discover_posts("https://blog.example.com/", limit=10)

        links = [p["link"] for p in posts]
        self.assertEqual(len(posts), 2)
        self.assertIn("https://blog.example.com/2026/01/01/deep-dive-into-lateral-movement", links)
        self.assertIn("https://blog.example.com/2026/01/02/phishing-kit-analysis", links)
        self.assertFalse(any("/about" in link or "/tag/" in link or "/subscribe" in link for link in links))

    @patch("marvis.knowledge.scraper.httpx.get")
    def test_extract_content_prefers_article_tag(self, mock_get):
        def side_effect(url, **kwargs):
            if "robots.txt" in url:
                return self._mock_response(404)
            return self._mock_response(200, POST_HTML)

        mock_get.side_effect = side_effect

        scraper = SiteScraper(min_delay=0)
        content = scraper.extract_content("https://blog.example.com/2026/01/01/deep-dive-into-lateral-movement")

        self.assertEqual(content["title"], "Deep Dive Into Lateral Movement Techniques")
        self.assertIn("Attackers commonly pivot", content["text"])
        self.assertNotIn("Footer text", content["text"])
        self.assertNotIn("Navigation", content["text"])

    @patch("marvis.knowledge.scraper.httpx.get")
    def test_robots_disallow_blocks_fetch(self, mock_get):
        robots_txt = "User-agent: *\nDisallow: /\n"

        def side_effect(url, **kwargs):
            if "robots.txt" in url:
                return self._mock_response(200, robots_txt)
            return self._mock_response(200, HOMEPAGE_HTML)

        mock_get.side_effect = side_effect

        scraper = SiteScraper(min_delay=0)
        posts = scraper.discover_posts("https://blocked.example.com/", limit=10)

        self.assertEqual(posts, [])

    @patch("marvis.knowledge.scraper.httpx.get")
    def test_scrape_site_orchestrates_discovery_and_extraction(self, mock_get):
        def side_effect(url, **kwargs):
            if "robots.txt" in url:
                return self._mock_response(404)
            if url == "https://blog.example.com/":
                return self._mock_response(200, HOMEPAGE_HTML)
            return self._mock_response(200, POST_HTML)

        mock_get.side_effect = side_effect

        scraper = SiteScraper(min_delay=0)
        result = scraper.scrape_site("https://blog.example.com/", post_limit=2)

        self.assertEqual(result["homepage"], "https://blog.example.com/")
        self.assertEqual(len(result["posts"]), 2)
        self.assertTrue(all("text" in post and post["text"] for post in result["posts"]))


if __name__ == "__main__":
    unittest.main()
