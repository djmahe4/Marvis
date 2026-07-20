import unittest
import os
from marvis.knowledge.memory import CVEMemory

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
