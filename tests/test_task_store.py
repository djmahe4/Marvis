import unittest
import os
from marvis.agents.task_store import TaskStore
from marvis.agents.orchestration import AgentTask, TaskStatus


class TestTaskStore(unittest.TestCase):
    def setUp(self):
        self.db_path = "tests/test_task_store.db"
        self.store = TaskStore(db_path=self.db_path)

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_upsert_and_load_round_trip(self):
        task = AgentTask(task_id="t1", capability="research", payload={"prompt": "hi"})
        self.store.upsert_task(task, queue_index=0)

        loaded = self.store.load_tasks()
        self.assertEqual(len(loaded), 1)
        self.assertEqual(loaded[0]["task_id"], "t1")
        self.assertEqual(loaded[0]["status"], "queued")
        self.assertEqual(loaded[0]["payload"], {"prompt": "hi"})

    def test_upsert_serializes_status_enum_as_text(self):
        task = AgentTask(task_id="t1", capability="research", payload={}, status=TaskStatus.RUNNING)
        self.store.upsert_task(task)
        loaded = self.store.load_tasks()
        self.assertEqual(loaded[0]["status"], "running")

    def test_queued_rows_restore_in_queue_index_order(self):
        self.store.upsert_task(AgentTask(task_id="t2", capability="research", payload={}), queue_index=1)
        self.store.upsert_task(AgentTask(task_id="t1", capability="research", payload={}), queue_index=0)

        loaded = self.store.load_tasks()
        self.assertEqual([t["task_id"] for t in loaded], ["t1", "t2"])

    def test_mark_orphaned_running_flips_to_interrupted(self):
        running = AgentTask(task_id="t1", capability="research", payload={}, status=TaskStatus.RUNNING)
        completed = AgentTask(task_id="t2", capability="research", payload={}, status=TaskStatus.COMPLETED)
        self.store.upsert_task(running)
        self.store.upsert_task(completed)

        affected = self.store.mark_orphaned_running()

        self.assertEqual(affected, ["t1"])
        loaded = {t["task_id"]: t["status"] for t in self.store.load_tasks()}
        self.assertEqual(loaded["t1"], "interrupted")
        self.assertEqual(loaded["t2"], "completed")

    def test_save_and_load_beliefs(self):
        self.store.save_belief("t1", {"response": "ok"})
        self.assertEqual(self.store.load_beliefs(), {"t1": {"response": "ok"}})

    def test_clear(self):
        self.store.upsert_task(AgentTask(task_id="t1", capability="research", payload={}))
        self.store.save_belief("t1", {"response": "ok"})
        self.store.clear()
        self.assertEqual(self.store.load_tasks(), [])
        self.assertEqual(self.store.load_beliefs(), {})


if __name__ == "__main__":
    unittest.main()
