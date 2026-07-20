# tests/test_wiki.py
import unittest
from marvis.knowledge.wiki import QuantumWiki

class TestQuantumWiki(unittest.TestCase):
    def test_article_entanglement(self):
        wiki = QuantumWiki()
        wiki.create_article("Qubit", "Fundamental unit of quantum info.", links=["Superposition"])
        wiki.create_article("Superposition", "Ability to exist in multiple states.", links=["Qubit"])
        
        # Verify entanglement link exists
        qubit = wiki.get_article("Qubit")
        self.assertIn("Superposition", qubit["entangled_links"])
