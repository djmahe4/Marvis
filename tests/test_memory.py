import unittest
import os
from marvis.knowledge.memory import CVEMemory, ResearchMemory

class TestCVEMemory(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_cve_memory.db"
        self.memory = CVEMemory(db_path=self.db_path)

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_save_and_recollect(self):
        # Save a challenge with keywords
        self.memory.save_challenge("sql-injection", ["web", "sql", "php"], "challenges/web/sql-injection/index.php")

        # Keyword search check
        results = self.memory.search_challenges("sql")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["challenge_id"], "sql-injection")


class TestResearchMemory(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_research_memory.db"
        self.memory = ResearchMemory(db_path=self.db_path)

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_save_and_search(self):
        self.memory.save_source(
            "https://krebsonsecurity.com/",
            "krebsonsecurity.com",
            "https://github.com/example/list",
            keywords=["krebsonsecurity.com"],
        )

        results = self.memory.search_sources("krebs")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["url"], "https://krebsonsecurity.com/")
        self.assertEqual(results[0]["domain"], "krebsonsecurity.com")

    def test_save_upserts_existing_url(self):
        self.memory.save_source("https://example.io/a", "example.io", "list-1")
        self.memory.save_source("https://example.io/a", "example.io", "list-2")

        results = self.memory.search_sources("example.io")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["source_list"], "list-2")
