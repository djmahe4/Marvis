import sqlite3
import json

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
