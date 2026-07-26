"""Route-level tests for the study surface (Part 5 / Phase 6): reviews,
grading, priorities, and focus sessions.

Follows the same pattern as TestSourceListRoutes in
test_source_list_and_ingest_routes.py: patches marvis.main's module-level
study_store with a real store pointed at a throwaway db, since the app's
persistence-disabled test configuration (MARVIS_PERSIST=0) otherwise leaves
this store as None."""
import os
import unittest

from fastapi.testclient import TestClient

from marvis.main import app

client = TestClient(app)


class TestStudyRoutes(unittest.TestCase):
    def setUp(self):
        import marvis.main as main_module
        from marvis.study.store import StudyStore

        self.db_path = "tests/test_study_routes.db"
        self._original = main_module.study_store
        main_module.study_store = StudyStore(db_path=self.db_path)

    def tearDown(self):
        import marvis.main as main_module

        main_module.study_store = self._original
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_create_and_grade_review_item(self):
        create_resp = client.post(
            "/api/v1/study/reviews",
            json={"subject_kind": "concept", "subject_ref": "sm2", "title": "SM-2 algorithm"},
        )
        self.assertEqual(create_resp.status_code, 200)
        item = create_resp.json()
        self.assertEqual(item["ease_factor"], 2.5)
        self.assertEqual(item["repetitions"], 0)

        list_resp = client.get("/api/v1/study/reviews")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()), 1)

        grade_resp = client.post(f"/api/v1/study/reviews/{item['item_id']}/grade", json={"grade": 5})
        self.assertEqual(grade_resp.status_code, 200)
        graded = grade_resp.json()
        self.assertEqual(graded["repetitions"], 1)
        self.assertEqual(graded["interval_days"], 1)
        self.assertEqual(graded["last_grade"], 5)
        self.assertIsNotNone(graded["due_at"])

        # A second good grade grows the interval to 6 per SM-2.
        grade_resp2 = client.post(f"/api/v1/study/reviews/{item['item_id']}/grade", json={"grade": 5})
        graded2 = grade_resp2.json()
        self.assertEqual(graded2["repetitions"], 2)
        self.assertEqual(graded2["interval_days"], 6)

        # A poor grade resets repetitions/interval.
        grade_resp3 = client.post(f"/api/v1/study/reviews/{item['item_id']}/grade", json={"grade": 1})
        graded3 = grade_resp3.json()
        self.assertEqual(graded3["repetitions"], 0)
        self.assertEqual(graded3["interval_days"], 1)

    def test_grade_out_of_range_rejected(self):
        create_resp = client.post(
            "/api/v1/study/reviews", json={"subject_kind": "concept", "subject_ref": "x"}
        )
        item_id = create_resp.json()["item_id"]
        resp = client.post(f"/api/v1/study/reviews/{item_id}/grade", json={"grade": 9})
        self.assertEqual(resp.status_code, 422)

    def test_create_and_list_priorities_with_quadrant(self):
        create_resp = client.post(
            "/api/v1/study/priorities",
            json={"subject_kind": "concept", "subject_ref": "urgent-thing", "urgent": True, "important": True},
        )
        self.assertEqual(create_resp.status_code, 200)
        self.assertEqual(create_resp.json()["quadrant"], "do")

        create_resp2 = client.post(
            "/api/v1/study/priorities",
            json={"subject_kind": "concept", "subject_ref": "someday", "urgent": False, "important": False},
        )
        self.assertEqual(create_resp2.json()["quadrant"], "eliminate")

        list_resp = client.get("/api/v1/study/priorities")
        self.assertEqual(list_resp.status_code, 200)
        items = list_resp.json()
        self.assertEqual(len(items), 2)
        quadrants = {item["subject_ref"]: item["quadrant"] for item in items}
        self.assertEqual(quadrants["urgent-thing"], "do")
        self.assertEqual(quadrants["someday"], "eliminate")

    def test_create_and_list_focus_sessions(self):
        create_resp = client.post(
            "/api/v1/study/focus",
            json={"planned_minutes": 25, "subject_kind": "concept", "subject_ref": "deep-work"},
        )
        self.assertEqual(create_resp.status_code, 200)
        focus = create_resp.json()
        self.assertEqual(focus["planned_minutes"], 25)
        self.assertIsNone(focus["ended_at"])

        list_resp = client.get("/api/v1/study/focus")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()), 1)

        end_resp = client.post(
            f"/api/v1/study/focus/{focus['focus_id']}/end",
            json={"completed": True, "interruptions": 2},
        )
        self.assertEqual(end_resp.status_code, 200)
        ended = end_resp.json()
        self.assertEqual(ended["completed"], 1)
        self.assertEqual(ended["interruptions"], 2)
        self.assertIsNotNone(ended["ended_at"])

    def test_study_routes_503_when_persistence_disabled(self):
        import marvis.main as main_module

        main_module.study_store = None
        resp = client.get("/api/v1/study/reviews")
        self.assertEqual(resp.status_code, 503)


if __name__ == "__main__":
    unittest.main()
