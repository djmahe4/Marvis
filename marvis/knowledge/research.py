# marvis/knowledge/research.py
"""Deterministic aggregation of blog/feed source lists (e.g. cybersecurity
blog lists hosted on GitHub). Fetches list documents, extracts every URL,
resolves any RSS/Atom feed URLs into their actual entries, deduplicates,
groups the results by domain, and correlates domains that are referenced by
more than one distinct source list.
"""
import logging
import os
import re
from urllib.parse import urlparse

import feedparser
import httpx

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")

URL_RE = re.compile(r"https?://[^\s)\"'>\]]+")
FEED_HINT_RE = re.compile(r"(rss|atom|/feed/?$|feed\.xml|feed\?|\.xml$)", re.IGNORECASE)
MAX_FEED_ENTRIES = 15

# Curated default pipeline: label -> raw source-list URLs for each repo.
DEFAULT_SOURCE_LISTS: dict[str, list[str]] = {
    "netbiosX/CyberSec-Blogs": [
        "https://raw.githubusercontent.com/netbiosX/CyberSec-Blogs/main/Red-Team.md",
        "https://raw.githubusercontent.com/netbiosX/CyberSec-Blogs/main/Purple-Team.md",
        "https://raw.githubusercontent.com/netbiosX/CyberSec-Blogs/main/Threat-Hunting.md",
        "https://raw.githubusercontent.com/netbiosX/CyberSec-Blogs/main/Threat-Intelligence.md",
        "https://raw.githubusercontent.com/netbiosX/CyberSec-Blogs/main/Detection-Engineering.md",
    ],
    "iNadeemDev/cyber-threat-intel-rss-feeds": [
        "https://raw.githubusercontent.com/iNadeemDev/cyber-threat-intel-rss-feeds/main/blogs.csv",
    ],
    "muchdogesec/awesome_threat_intel_blogs": [
        "https://raw.githubusercontent.com/muchdogesec/awesome_threat_intel_blogs/main/README.md",
    ],
    "mr-r3b00t/cyber_rss": [
        "https://raw.githubusercontent.com/mr-r3b00t/cyber_rss/main/README.md",
    ],
    "lwkb808/allinfosecnews_sources": [
        "https://raw.githubusercontent.com/lwkb808/allinfosecnews_sources/main/README.md",
    ],
    "TalEliyahu/awesome-security-newsletters": [
        "https://raw.githubusercontent.com/TalEliyahu/awesome-security-newsletters/main/README.md",
    ],
    "veorq/awesome-post-quantum":[
        "https://raw.githubusercontent.com/veorq/awesome-post-quantum/master/README.md"
    ],
    "bro256/Awesome-PQC-Resources":[
        "https://raw.githubusercontent.com/bro256/Awesome-PQC-Resources/main/README.md"
    ],
    "qtonicquantum/awesome-pqc":[
        "https://raw.githubusercontent.com/qtonicquantum/awesome-pqc/main/README.md"
    ]
}


class BlogResearchAggregator:
    """Fetches source-list documents, extracts links, resolves RSS/Atom feeds,
    dedupes, groups by domain, and correlates domains across source lists."""

    def __init__(self, timeout: float = 10.0):
        self.timeout = timeout

    def _to_raw_url(self, url: str) -> str:
        """Normalize a GitHub blob URL to its raw.githubusercontent.com equivalent."""
        if "github.com" in url and "/blob/" in url:
            return url.replace("github.com", "raw.githubusercontent.com").replace("/blob/", "/")
        return url

    def _tree_file_urls(self, url: str) -> list[str]:
        """Expand a GitHub `/tree/<branch>/<path>` URL into raw file URLs for its
        markdown/JSON/CSV contents, using the same GitHub trees API pattern as
        GitHubTreeTraverser."""
        match = re.match(
            r"https?://github\.com/([^/]+)/([^/]+)/tree/([^/]+)/?(.*)", url
        )
        if not match:
            return [url]

        owner, repo, branch, subpath = match.groups()
        api_url = f"https://api.github.com/repos/{owner}/{repo}/git/trees/{branch}?recursive=1"
        headers = {}
        token = os.environ.get("GITHUB_TOKEN")
        if token:
            headers["Authorization"] = f"token {token}"

        try:
            response = httpx.get(api_url, headers=headers, timeout=self.timeout)
            if response.status_code != 200:
                logging.warning(f"Failed to list tree for {url}: {response.status_code}")
                return []
        except Exception as e:
            logging.error(f"Error listing tree for {url}: {e}")
            return []

        tree_data = response.json().get("tree", [])
        raw_urls = []
        for node in tree_data:
            if node.get("type") != "blob":
                continue
            path = node.get("path", "")
            if subpath and not path.startswith(subpath):
                continue
            if path.endswith((".md", ".json", ".csv")):
                raw_urls.append(
                    f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}"
                )
        return raw_urls

    def _fetch_text(self, url: str) -> str | None:
        try:
            response = httpx.get(url, follow_redirects=True, timeout=self.timeout)
            if response.status_code == 200:
                return response.text
            logging.warning(f"Could not fetch {url} (status: {response.status_code})")
        except Exception as e:
            logging.error(f"Error fetching {url}: {e}")
        return None

    def _domain(self, url: str) -> str:
        netloc = urlparse(url).netloc.lower()
        return netloc[4:] if netloc.startswith("www.") else netloc

    def _looks_like_feed(self, url: str) -> bool:
        return bool(FEED_HINT_RE.search(url))

    def _fetch_feed_entries(self, feed_url: str) -> list[dict]:
        """Fetch an RSS/Atom feed and return its entries (title/link/published)."""
        content = self._fetch_text(feed_url)
        if content is None:
            return []
        try:
            parsed = feedparser.parse(content)
        except Exception as e:
            logging.error(f"Error parsing feed {feed_url}: {e}")
            return []

        entries = []
        for entry in parsed.entries[:MAX_FEED_ENTRIES]:
            link = entry.get("link", "")
            if not link:
                continue
            entries.append({
                "title": entry.get("title", ""),
                "link": link,
                "published": entry.get("published", ""),
                "source_feed": feed_url,
            })
        return entries

    @staticmethod
    def _normalize_sources(sources: list[str] | dict[str, list[str]]) -> dict[str, list[str]]:
        """Normalize input into {label: [list_urls]}. A flat list treats each
        URL as its own independent label (matching the original per-list
        behavior); a dict groups multiple raw files under one named source."""
        if isinstance(sources, dict):
            return sources
        return {url: [url] for url in sources}

    def aggregate(
        self,
        sources: list[str] | dict[str, list[str]],
        filter_domain: str | None = None,
    ) -> dict:
        """Fetch each source list, extract every URL referenced in its content,
        resolve any RSS/Atom feed URLs into their real entries, dedupe
        globally, group the unique set by domain, and correlate domains that
        are referenced by more than one distinct labeled source list.

        Returns:
            {
                "total": int,          # total URLs found across all lists (pre-dedupe)
                "unique": int,         # unique URL count after dedupe
                "groups": {domain: [urls, ...], ...},
                "per_list": {list_url: {"fetched": bool, "found": int}, ...},
                "feed_entries": {feed_url: [{"title", "link", "published", "source_feed"}, ...]},
                "correlated_domains": {domain: [label, ...]},  # seen in 2+ labeled lists
            }
        """
        labeled_lists = self._normalize_sources(sources)

        all_urls: list[str] = []
        per_list: dict[str, dict] = {}
        feed_entries: dict[str, list[dict]] = {}
        domain_labels: dict[str, set[str]] = {}

        for label, list_urls in labeled_lists.items():
            label_urls: list[str] = []

            for list_url in list_urls:
                expanded = self._tree_file_urls(list_url)
                found_for_list = 0
                fetched_any = False
                for target in expanded:
                    target = self._to_raw_url(target)
                    content = self._fetch_text(target)
                    if content is None:
                        continue
                    fetched_any = True
                    found = URL_RE.findall(content)
                    found_for_list += len(found)
                    label_urls.extend(found)
                per_list[list_url] = {"fetched": fetched_any, "found": found_for_list}

            # Resolve any feed URLs discovered in this label's content into entries,
            # attributing their entry links to the same label for correlation.
            for candidate in list(label_urls):
                if self._looks_like_feed(candidate) and candidate not in feed_entries:
                    entries = self._fetch_feed_entries(candidate)
                    if entries:
                        feed_entries[candidate] = entries
                        label_urls.extend(entry["link"] for entry in entries)

            all_urls.extend(label_urls)
            for url in label_urls:
                domain_labels.setdefault(self._domain(url), set()).add(label)

        unique_urls = sorted(set(u.rstrip(".,;") for u in all_urls))

        if filter_domain:
            unique_urls = [u for u in unique_urls if filter_domain.lower() in u.lower()]

        groups: dict[str, list[str]] = {}
        for url in unique_urls:
            domain = self._domain(url)
            groups.setdefault(domain, []).append(url)

        correlated_domains = {
            domain: sorted(labels)
            for domain, labels in domain_labels.items()
            if len(labels) > 1 and domain in groups
        }

        return {
            "total": len(all_urls),
            "unique": len(unique_urls),
            "groups": groups,
            "per_list": per_list,
            "feed_entries": feed_entries,
            "correlated_domains": correlated_domains,
        }

    def run_default_pipeline(self, filter_domain: str | None = None) -> dict:
        """Run aggregation over the curated default source lists."""
        return self.aggregate(DEFAULT_SOURCE_LISTS, filter_domain)
