# marvis/knowledge/wiki.py
from typing import Any


class QuantumWiki:
    def __init__(self, store: Any | None = None):
        self.articles = {}
        self._store = store

    def create_article(self, title: str, content: str, links: list[str] = None) -> dict:
        self.articles[title] = {
            "title": title,
            "content": content,
            "entangled_links": links or []
        }
        if self._store is not None:
            self._store.save_article(title, content, links or [])
        return self.articles[title]

    def get_article(self, title: str) -> dict:
        if title not in self.articles:
            raise ValueError("Article not found")
        return self.articles[title]
