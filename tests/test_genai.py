import unittest
from unittest.mock import MagicMock, patch
import time
import os
import asyncio
from marvis.genai_client import RateLimiter, GenAIClient

class TestRateLimiter(unittest.TestCase):
    def test_default_rpd_limits_cover_both_knowledge_curator_models(self):
        limiter = RateLimiter()
        self.assertEqual(limiter.rpd_limits["gemini-3.1-flash-lite"], 500)
        self.assertEqual(limiter.rpd_limits["gemini-3.5-flash-lite"], 500)

    def test_rpd_limit_exceeded(self):
        # Setup RPD limit of 2 for a test model
        limiter = RateLimiter(rpm=5, rpd_limits={"test-model": 2})
        
        # Make 2 requests
        limiter.check_and_wait("test-model")
        limiter.record_request("test-model")
        
        limiter.check_and_wait("test-model")
        limiter.record_request("test-model")
        
        # 3rd request should fail
        with self.assertRaises(ValueError) as context:
            limiter.check_and_wait("test-model")
        self.assertIn("RPD limit of 2 exceeded", str(context.exception))

    def test_rpm_limit_wait(self):
        # Setup RPM limit of 3
        limiter = RateLimiter(rpm=3, rpd_limits={"test-model": 10})
        
        current_time = [1000.0]
        
        def fake_time():
            return current_time[0]
            
        def fake_sleep(seconds):
            current_time[0] += seconds

        with patch("time.time", side_effect=fake_time), patch("time.sleep", side_effect=fake_sleep) as mock_sleep:
            # Simulate 3 requests immediately
            for _ in range(3):
                limiter.check_and_wait("test-model")
                limiter.record_request("test-model")
                
            # The 4th request within 60s should trigger check_and_wait which sleeps
            limiter.check_and_wait("test-model")
            self.assertTrue(mock_sleep.called)


class TestGenAIClient(unittest.TestCase):
    @patch("google.genai.Client")
    def test_key_rotation_on_failure(self, mock_genai_client):
        # Create client mocks
        primary_mock_instance = MagicMock()
        secondary_mock_instance = MagicMock()
        
        # When calling generate_content on primary, raise an error. Secondary should succeed.
        primary_mock_instance.models.generate_content.side_effect = Exception("API Key Expired or Quota Exceeded")
        secondary_mock_instance.models.generate_content.return_value = MagicMock(text="Success response")
        
        # Set mock return values for genai.Client instantiation
        mock_genai_client.side_effect = [primary_mock_instance, secondary_mock_instance]
        
        client = GenAIClient(
            primary_key="PRIMARY_KEY_123",
            secondary_key="SECONDARY_KEY_456",
            rpm=10,
            rpd_limits={"test-model": 10}
        )
        
        # Call generate_content. It should fail on primary, switch to secondary, and succeed.
        response = client.generate_content("test-model", "Hello")
        
        self.assertEqual(response.text, "Success response")
        self.assertEqual(client.current_key, "SECONDARY_KEY_456")
        self.assertEqual(mock_genai_client.call_count, 2)

    @patch("google.genai.Client")
    @patch("time.sleep")
    def test_wait_and_resume_when_all_fail(self, mock_sleep, mock_genai_client):
        # Create client mock that always fails
        mock_instance = MagicMock()
        mock_instance.models.generate_content.side_effect = Exception("General API Error")
        mock_genai_client.return_value = mock_instance
        
        # Client with only primary key (no secondary key)
        client = GenAIClient(
            primary_key="PRIMARY_KEY_123",
            secondary_key=None,
            rpm=10,
            rpd_limits={"test-model": 10}
        )
        
        with self.assertRaises(Exception):
            client.generate_content("test-model", "Hello")
            
        # Should have slept for retries
        self.assertTrue(mock_sleep.called)
        self.assertEqual(mock_sleep.call_count, 2)

    @patch("google.genai.Client")
    def test_placeholder_secondary_key_is_discarded(self, mock_genai_client):
        """A secondary key left as an unfilled placeholder (e.g. copied
        verbatim from .env.example, or the 'DUMMY_...' fallback pattern
        marvis/api/state.py uses for a missing primary key) must be
        discarded rather than treated as a real rotation target -- rotating
        into a bogus key would just trade one guaranteed-failing key for
        another."""
        mock_genai_client.return_value = MagicMock()

        for placeholder in (
            "your-secondary-key-here",
            "DUMMY_SECONDARY_KEY",
            "",
            "   ",
            None,
        ):
            client = GenAIClient(primary_key="PRIMARY_KEY_123", secondary_key=placeholder)
            self.assertIsNone(client.secondary_key, msg=f"placeholder {placeholder!r} was not discarded")

    @patch("google.genai.Client")
    def test_real_looking_secondary_key_is_kept(self, mock_genai_client):
        mock_genai_client.return_value = MagicMock()
        client = GenAIClient(primary_key="PRIMARY_KEY_123", secondary_key="AQ.RealSecondaryKey987")
        self.assertEqual(client.secondary_key, "AQ.RealSecondaryKey987")

    @patch("google.genai.Client")
    def test_rotate_key_never_switches_to_a_discarded_placeholder(self, mock_genai_client):
        mock_genai_client.return_value = MagicMock()
        client = GenAIClient(primary_key="PRIMARY_KEY_123", secondary_key="your-secondary-key-here")

        switched = client.rotate_key()

        self.assertFalse(switched)
        self.assertEqual(client.current_key, "PRIMARY_KEY_123")


from marvis.agents.orchestration import AgentDefinition, AgentRegistry, TaskOrchestrator, TaskStatus

class TestActiveOrchestrator(unittest.IsolatedAsyncioTestCase):
    @patch("google.genai.Client")
    async def test_active_execution_success(self, mock_genai_client):
        # Setup mocks
        mock_instance = MagicMock()
        mock_instance.models.generate_content.return_value = MagicMock(text="Model output content")
        mock_genai_client.return_value = mock_instance
        
        # Setup GenAIClient
        genai_client = GenAIClient(
            primary_key="PRIMARY_KEY_123",
            secondary_key=None,
            rpm=10,
            rpd_limits={"gemma-4-31b-it": 10}
        )
        
        # Setup Orchestrator
        registry = AgentRegistry()
        registry.register(
            AgentDefinition(
                name="Researcher",
                model="gemma-4-31b-it",
                capabilities={"research"}
            )
        )
        
        status_changes = []
        def on_status_change(task):
            status_changes.append(task.status)
            
        orchestrator = TaskOrchestrator(
            registry=registry,
            max_parallel=2,
            genai_client=genai_client,
            on_status_change=on_status_change
        )
        
        # Submit task
        task = orchestrator.submit("research", {"prompt": "What is 2+2?"})
        
        # Give the event loop a chance to run the background tasks
        await asyncio.sleep(0.1)
        
        # Verify execution succeeded and status updated
        self.assertEqual(task.status, TaskStatus.COMPLETED)
        self.assertEqual(task.result, {"response": "Model output content"})
        self.assertIn(TaskStatus.RUNNING, status_changes)
        self.assertIn(TaskStatus.COMPLETED, status_changes)


if __name__ == "__main__":
    unittest.main()
