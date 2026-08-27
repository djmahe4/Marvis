# marvis/study/question_bank.py
"""Question Bank and Assessment Engine for study workflows.
"""
from __future__ import annotations

import uuid
from enum import Enum
from typing import Any, Dict, List, Optional


class ProblemType(str, Enum):
    MCQ = "mcq"
    SHORT_ANSWER = "short_answer"
    CODING = "coding"
    DERIVATION = "derivation"


class QuestionBankEngine:
    """Manages question creation, evaluation, and batch generation."""

    def __init__(self) -> None:
        self.questions: Dict[str, dict] = {}

    def create_question(
        self,
        problem_type: ProblemType | str,
        question: str,
        options: Optional[List[str]] = None,
        correct_answer: Optional[str] = None,
        starter_code: Optional[str] = None,
        test_suite: Optional[List[dict]] = None,
        topic: str = "General",
    ) -> dict:
        """Creates and stores a question item in the bank."""
        if isinstance(problem_type, str):
            problem_type = ProblemType(problem_type)

        question_id = str(uuid.uuid4())
        question_item = {
            "id": question_id,
            "problem_type": problem_type.value,
            "question": question,
            "options": options or [],
            "correct_answer": correct_answer,
            "starter_code": starter_code,
            "test_suite": test_suite or [],
            "topic": topic,
            "hints": [
                f"Consider the fundamental principles of {topic}.",
                "Double check standard assumptions and edge cases.",
            ],
        }
        self.questions[question_id] = question_item
        return question_item

    def evaluate_answer(self, question_id: str, student_answer: Optional[str]) -> dict:
        """Evaluates student's answer against the target question."""
        question_item = self.questions.get(question_id)
        if not question_item:
            return {
                "is_correct": False,
                "feedback": f"Question {question_id} not found in question bank.",
                "hints": [],
            }

        correct_answer = question_item.get("correct_answer")
        hints = question_item.get("hints", [])
        p_type = question_item.get("problem_type")

        if student_answer is None or not str(student_answer).strip():
            return {
                "is_correct": False,
                "feedback": "No answer provided.",
                "hints": hints,
            }

        if not correct_answer:
            # Open-ended or test-suite driven
            return {
                "is_correct": True,
                "feedback": "Answer recorded for review.",
                "hints": hints,
            }

        # Normalize answers for comparison
        clean_student = str(student_answer).strip().lower()
        clean_correct = str(correct_answer).strip().lower()

        if p_type == ProblemType.MCQ.value:
            is_correct = clean_student == clean_correct
        elif p_type == ProblemType.SHORT_ANSWER.value:
            is_correct = clean_student == clean_correct or clean_correct in clean_student
        else:
            is_correct = clean_student == clean_correct

        feedback = (
            "Correct! Excellent work."
            if is_correct
            else f"Incorrect. Target answer is: {correct_answer}"
        )

        return {
            "is_correct": is_correct,
            "feedback": feedback,
            "hints": hints if not is_correct else [],
        }

    def generate_with_llm(
        self,
        genai_client: Any,
        topic: str,
        count: int = 3,
        difficulty: str = "medium",
        problem_types: Optional[List[str]] = None,
    ) -> List[dict]:
        """Generates dynamic practice problems using few-shot structured LLM prompting."""
        if not topic or not isinstance(topic, str):
            topic = "General"
        sanitized_topic = topic.replace("\n", " ").replace('"', '\\"')[:200]
        sanitized_difficulty = str(difficulty).replace("\n", " ").replace('"', '\\"')[:50]

        if problem_types is None:
            problem_types = ["mcq", "short_answer", "coding", "derivation"]
        allowed_types = [p for p in problem_types if p in {"mcq", "short_answer", "coding", "derivation"}]

        few_shot_examples = """
Example 1 (MCQ):
{
  "problem_type": "mcq",
  "question": "In the BB84 protocol, why can an eavesdropper (Eve) not measure qubits without introducing errors?",
  "options": [
    "A) Eve lacks the secret classical key",
    "B) Quantum no-cloning and Heisenberg uncertainty principle cause state collapse in conjugate bases",
    "C) The photons travel faster than light",
    "D) Quantum entanglement self-destructs upon transmission"
  ],
  "correct_answer": "B) Quantum no-cloning and Heisenberg uncertainty principle cause state collapse in conjugate bases",
  "hints": ["Consider what happens when measuring a diagonal state in a rectilinear basis."]
}

Example 2 (Coding):
{
  "problem_type": "coding",
  "question": "Implement a Python function `hadamard_transform(state_vector)` that applies the 2x2 Hadamard matrix to a single-qubit state vector [alpha, beta].",
  "starter_code": "import numpy as np\\n\\ndef hadamard_transform(state_vector):\\n    # TODO: apply H = (1/sqrt(2)) * [[1, 1], [1, -1]]\\n    pass",
  "test_suite": [
    {"input": "[1, 0]", "expected": "[0.7071, 0.7071]"}
  ],
  "hints": ["Matrix H = 1/sqrt(2) * np.array([[1, 1], [1, -1]])"]
}
"""

        prompt = f"""You are a master technical educator. Generate {count} high-quality, practical practice problems for the topic "{sanitized_topic}" at a "{sanitized_difficulty}" difficulty level.

Allowed problem types: {', '.join(allowed_types)}

Use few-shot examples for style:
{few_shot_examples}

Return a valid JSON array of objects with keys:
- problem_type: string ("mcq", "short_answer", "coding", "derivation")
- question: string (detailed, clear problem statement)
- options: list of strings (for MCQ only, else null)
- correct_answer: string
- starter_code: string (for coding only, else null)
- test_suite: list of objects (for coding only, else null)
- hints: list of strings
- topic: string
"""
        try:
            resp = genai_client.generate_content(
                model="gemini-2.0-flash",
                contents=prompt,
                response_mime_type="application/json"
            )
            raw = resp.text if hasattr(resp, "text") else str(resp)
            import json
            items = json.loads(raw)
            if isinstance(items, dict):
                if "questions" in items and isinstance(items["questions"], list):
                    items = items["questions"]
                else:
                    items = [items]
            if not isinstance(items, list):
                items = []

            created = []
            for item in items:
                if not isinstance(item, dict):
                    continue
                q = self.create_question(
                    problem_type=item.get("problem_type", "short_answer"),
                    question=item.get("question", f"Question on {sanitized_topic}"),
                    options=item.get("options") if isinstance(item.get("options"), list) else None,
                    correct_answer=str(item.get("correct_answer")) if item.get("correct_answer") is not None else None,
                    starter_code=item.get("starter_code"),
                    test_suite=item.get("test_suite") if isinstance(item.get("test_suite"), list) else None,
                    topic=sanitized_topic
                )
                if "hints" in item and isinstance(item["hints"], list):
                    q["hints"] = item["hints"]
                created.append(q)
            return created if created else self.batch_generate_questions(sanitized_topic, count=count, difficulty=sanitized_difficulty)
        except Exception:
            # Fallback to local structured generator
            return self.batch_generate_questions(sanitized_topic, count=count, difficulty=sanitized_difficulty)

    def evaluate_with_llm(
        self,
        genai_client: Any,
        question_id: str,
        student_answer: Optional[str],
    ) -> dict:
        """Evaluates conceptual or coding answer using multi-step LLM reasoning."""
        q = self.questions.get(question_id)
        if not q:
            return {"is_correct": False, "feedback": "Question not found.", "hints": []}

        if student_answer is None or not str(student_answer).strip():
            return {
                "is_correct": False,
                "confidence_score": 1.0,
                "feedback": "No student answer submitted.",
                "hints": q.get("hints", []),
            }

        # Sanitize student answer to prevent prompt injection escape
        clean_input = str(student_answer).replace("'''", "   ").replace('"""', '   ')[:4000]

        prompt = f"""You are an insightful technical tutor evaluating student work.
Question: {q.get('question')}
Type: {q.get('problem_type')}
Expected Target Answer: {q.get('correct_answer')}

Student's Submitted Answer:
<student_response>
{clean_input}
</student_response>

Analyze the student's answer for conceptual accuracy, partial correctness, edge cases, and misconceptions.
Return valid JSON with:
{{
  "is_correct": true/false,
  "confidence_score": 0.0 to 1.0,
  "feedback": "constructive, encouraging explanation of strengths and misconceptions",
  "hints": ["hint 1", "hint 2"]
}}
"""
        try:
            resp = genai_client.generate_content(
                model="gemini-2.0-flash",
                contents=prompt,
                response_mime_type="application/json"
            )
            import json
            raw = resp.text if hasattr(resp, "text") else str(resp)
            data = json.loads(raw)
            if isinstance(data, dict):
                return data
            return self.evaluate_answer(question_id, student_answer)
        except Exception:
            return self.evaluate_answer(question_id, student_answer)

    def batch_generate_questions(
        self,
        topic: str,
        count: int = 5,
        difficulty: str = "medium",
    ) -> List[dict]:
        """Generates a batch of questions for a specific topic and difficulty."""
        generated: List[dict] = []
        templates = [
            (
                ProblemType.MCQ,
                f"Which concept best applies to {topic} at a {difficulty} level?",
                ["Option A: Principle 1", "Option B: Principle 2", "Option C: Principle 3", "Option D: Principle 4"],
                "Option A: Principle 1",
            ),
            (
                ProblemType.SHORT_ANSWER,
                f"Define the key metric used in {topic}.",
                None,
                f"{topic} standard metric",
            ),
            (
                ProblemType.CODING,
                f"Implement the core algorithm for {topic}.",
                None,
                "def solve(): return True",
            ),
            (
                ProblemType.DERIVATION,
                f"Derive the governing equation for {topic}.",
                None,
                "d/dt [x] = f(x)",
            ),
        ]

        for i in range(count):
            p_type, q_text, opts, ans = templates[i % len(templates)]
            item = self.create_question(
                problem_type=p_type,
                question=f"[{difficulty.upper()}] Q{i+1}: {q_text}",
                options=opts,
                correct_answer=ans,
                topic=topic,
            )
            generated.append(item)

        return generated

