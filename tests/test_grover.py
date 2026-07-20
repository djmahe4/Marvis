import unittest
from marvis.knowledge.grover import grover_amplify

class TestGroverRetrieval(unittest.TestCase):
    def test_amplitude_amplification(self):
        # List of items with their initial weights (simulating match score)
        items = [
            {"id": "doc1", "score": 0.1},
            {"id": "doc2", "score": 0.8}, # Target high match
            {"id": "doc3", "score": 0.2}
        ]
        amplified = grover_amplify(items)
        # Verify weight of best match is amplified relative to average
        self.assertTrue(amplified[1]["score"] > 1.2)
