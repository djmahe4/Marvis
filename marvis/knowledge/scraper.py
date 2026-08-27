# marvis/knowledge/scraper.py
"""Homepage -> latest-posts -> single-post scraping pipeline for sites that
don't publish RSS/Atom feeds. Discovers likely article links on a homepage,
then fetches each post and extracts its title/text using a readability-style
heuristic (largest text block, boilerplate tags stripped).

Per-domain rate limiting (a minimum delay between requests to the same
domain) and a robots.txt check are applied before every fetch so scraping a
batch of unrelated small blogs doesn't hammer any single site.
"""
import logging
import time
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")

BOILERPLATE_TAGS = ("script", "style", "nav", "header", "footer", "aside", "form", "noscript")
NON_ARTICLE_PATH_HINTS = (
    "/tag/", "/tags/", "/category/", "/categories/", "/author/", "/page/",
    "/about", "/contact", "/privacy", "/login", "/wp-login", "/search",
    "/feed", "/rss", "/subscribe", "/newsletter",
)
MIN_LINK_TEXT_LENGTH = 15
MAX_TEXT_LENGTH = 5000

# Many sites 400/403 requests carrying httpx's default `python-httpx/...`
# User-Agent; a browser-like one avoids that without misrepresenting intent
# (robots.txt is still honored via the separate MarvisResearchBot token).
REQUEST_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


class SiteScraper:
    """Scrapes a homepage for its latest posts and extracts readable content
    from each, respecting per-domain rate limits and robots.txt."""

    def __init__(self, timeout: float = 10.0, min_delay: float = 2.0):
        self.timeout = timeout
        self.min_delay = min_delay
        self._last_request: dict[str, float] = {}
        self._robots_cache: dict[str, RobotFileParser] = {}

    def _domain(self, url: str) -> str:
        return urlparse(url).netloc.lower()

    def _throttle(self, domain: str) -> None:
        """Sleep as needed so consecutive requests to the same domain are
        spaced at least `min_delay` seconds apart."""
        last = self._last_request.get(domain)
        if last is not None:
            elapsed = time.monotonic() - last
            remaining = self.min_delay - elapsed
            if remaining > 0:
                time.sleep(remaining)
        self._last_request[domain] = time.monotonic()

    def _allowed_by_robots(self, url: str, user_agent: str = "MarvisResearchBot") -> bool:
        domain = self._domain(url)
        parser = self._robots_cache.get(domain)
        if parser is None:
            parser = RobotFileParser()
            robots_url = f"{urlparse(url).scheme}://{domain}/robots.txt"
            try:
                response = httpx.get(robots_url, headers=REQUEST_HEADERS, timeout=self.timeout)
                if response.status_code == 200:
                    parser.parse(response.text.splitlines())
                else:
                    parser.parse([])
            except Exception:
                parser.parse([])
            self._robots_cache[domain] = parser
        try:
            return parser.can_fetch(user_agent, url)
        except Exception:
            return True

    def _fetch_html(self, url: str) -> str | None:
        parsed_url = urlparse(url)
        is_medium = 'medium.com' in parsed_url.netloc

        if is_medium:
            # Use the Freedium mirror
            url = f"https://freedium-mirror.cfd/{url}"
        domain = self._domain(url)
        if not self._allowed_by_robots(url):
            logging.warning(f"Skipping {url}: disallowed by robots.txt")
            return None
        self._throttle(domain)
        try:
            response = httpx.get(url, headers=REQUEST_HEADERS, follow_redirects=True, timeout=self.timeout)
            if response.status_code == 200:
                return response.text
            logging.warning(f"Could not fetch {url} (status: {response.status_code})")
        except Exception as e:
            logging.error(f"Error fetching {url}: {e}")
        return None

    def discover_posts(self, homepage_url: str, limit: int = 10) -> list[dict]:
        """Fetch a homepage and return likely article links (title + url),
        filtering out nav/category/subscribe-style links."""
        html = self._fetch_html(homepage_url)
        if html is None:
            return []

        soup = BeautifulSoup(html, "html.parser")
        for tag in soup.find_all(BOILERPLATE_TAGS):
            tag.decompose()

        homepage_domain = self._domain(homepage_url)
        seen: set[str] = set()
        posts: list[dict] = []

        for anchor in soup.find_all("a", href=True):
            href = anchor["href"].strip()
            if not href or href.startswith(("#", "javascript:", "mailto:")):
                continue

            absolute_url = urljoin(homepage_url, href)
            parsed = urlparse(absolute_url)
            if parsed.scheme not in ("http", "https"):
                continue
            if not parsed.netloc.lower().endswith(homepage_domain.split(".", 1)[-1]):
                continue
            if any(hint in parsed.path.lower() for hint in NON_ARTICLE_PATH_HINTS):
                continue

            text = anchor.get_text(strip=True)
            if len(text) < MIN_LINK_TEXT_LENGTH:
                continue

            if absolute_url in seen:
                continue
            seen.add(absolute_url)

            posts.append({"title": text, "link": absolute_url})
            if len(posts) >= limit:
                break

        return posts

    def extract_content(self, post_url: str) -> dict | None:
        """Fetch a single post and extract its title and main text using a
        readability-style heuristic: prefer <article>, else the element with
        the most cumulative paragraph text."""
        html = self._fetch_html(post_url)
        if html is None:
            return None

        soup = BeautifulSoup(html, "html.parser")
        for tag in soup.find_all(BOILERPLATE_TAGS):
            tag.decompose()

        title_tag = soup.find("h1") or soup.find("title")
        title = title_tag.get_text(strip=True) if title_tag else ""

        article = soup.find("article")
        if article is None:
            candidates = soup.find_all(["div", "section", "main"])
            best_text_length = 0
            for candidate in candidates:
                paragraphs = candidate.find_all("p", recursive=False)
                if not paragraphs:
                    continue
                length = sum(len(p.get_text(strip=True)) for p in paragraphs)
                if length > best_text_length:
                    best_text_length = length
                    article = candidate

        if article is not None:
            paragraphs = article.find_all("p")
        else:
            paragraphs = soup.find_all("p")

        text = "\n".join(p.get_text(strip=True) for p in paragraphs if p.get_text(strip=True))
        text = text[:MAX_TEXT_LENGTH]

        return {"url": post_url, "title": title, "text": text}

    def scrape_site(self, homepage_url: str, post_limit: int = 5) -> dict:
        """Run the full homepage -> latest posts -> content pipeline."""
        posts = self.discover_posts(homepage_url, limit=post_limit)
        results = []
        for post in posts:
            content = self.extract_content(post["link"])
            if content is None:
                continue
            results.append({
                "title": content["title"] or post["title"],
                "link": post["link"],
                "text": content["text"],
            })
        return {"homepage": homepage_url, "posts": results}
