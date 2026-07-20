import unittest
from marvis.knowledge.diff_analyzer import parse_git_diff

class TestDiffAnalyzer(unittest.TestCase):
    def test_parse_simple_diff(self):
        sample_diff = (
            "+++ b/src/auth.c\n"
            "@@ -10,3 +10,3 @@\n"
            "-char *password = get_input();\n"
            "+char *password = secure_sanitize(get_input());\n"
        )
        parsed = parse_git_diff(sample_diff)
        self.assertEqual(len(parsed), 1)
        self.assertEqual(parsed[0]["file"], "src/auth.c")
        self.assertIn("secure_sanitize", parsed[0]["added_lines"][0])
