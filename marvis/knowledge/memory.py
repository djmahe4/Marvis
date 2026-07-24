import sqlite3
import json


class ResearchMemory:
    """Persists deduplicated research sources discovered by BlogResearchAggregator."""

    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS research_sources (
                    url TEXT PRIMARY KEY,
                    domain TEXT,
                    source_list TEXT,
                    keywords TEXT,
                    summary TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def save_source(self, url: str, domain: str, source_list: str, keywords: list[str] | None = None) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """INSERT INTO research_sources (url, domain, source_list, keywords)
                   VALUES (?, ?, ?, ?)
                   ON CONFLICT(url) DO UPDATE SET
                       domain=excluded.domain,
                       source_list=excluded.source_list,
                       keywords=excluded.keywords""",
                (url, domain, source_list, json.dumps(keywords or [])),
            )
            conn.commit()
        finally:
            conn.close()

    def search_sources(self, query: str) -> list[dict]:
        results = []
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            cursor = conn.execute(
                """SELECT * FROM research_sources
                   WHERE url LIKE ? OR domain LIKE ? OR keywords LIKE ?
                   ORDER BY created_at DESC""",
                (f"%{query}%", f"%{query}%", f"%{query}%"),
            )
            for row in cursor.fetchall():
                results.append({
                    "url": row["url"],
                    "domain": row["domain"],
                    "source_list": row["source_list"],
                    "keywords": json.loads(row["keywords"]) if row["keywords"] else [],
                    "created_at": row["created_at"],
                })
        finally:
            conn.close()
        return results


class CVEMemory:
    def __init__(self, db_path: str = "cve_memory.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS challenge_records (
                    challenge_id TEXT PRIMARY KEY,
                    keywords TEXT,
                    path TEXT
                )
            """)
            conn.commit()
        finally:
            conn.close()

    def save_challenge(self, challenge_id: str, keywords: list[str], path: str) -> None:
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "INSERT OR REPLACE INTO challenge_records (challenge_id, keywords, path) VALUES (?, ?, ?)",
                (challenge_id, json.dumps(keywords), path)
            )
            conn.commit()
        finally:
            conn.close()

    def search_challenges(self, keyword: str) -> list[dict]:
        results = []
        conn = sqlite3.connect(self.db_path)
        try:
            conn.row_factory = sqlite3.Row
            cursor = conn.execute(
                "SELECT * FROM challenge_records WHERE keywords LIKE ?", 
                (f"%{keyword}%",)
            )
            for row in cursor.fetchall():
                keywords = json.loads(row["keywords"])
                if any(keyword.lower() in kw.lower() for kw in keywords):
                    results.append({
                        "challenge_id": row["challenge_id"],
                        "keywords": keywords,
                        "path": row["path"]
                    })
        finally:
            conn.close()
        return results
