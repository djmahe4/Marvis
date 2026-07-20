# marvis/knowledge/wiki.py
class QuantumWiki:
    def __init__(self):
        self.articles = {}

    def create_article(self, title: str, content: str, links: list[str] = None) -> dict:
        self.articles[title] = {
            "title": title,
            "content": content,
            "entangled_links": links or []
        }
        return self.articles[title]

    def get_article(self, title: str) -> dict:
        if title not in self.articles:
            raise ValueError("Article not found")
        return self.articles[title]
