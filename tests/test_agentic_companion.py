import math
import os
import sqlite3
import pytest

from marvis.memory.engine import MemoryEngine
from marvis.memory.persona_manager import PersonaManager
from marvis.wellness.ocd_support import OCDSupportEngine, GroundingTechnique
from marvis.wellness.eisenhower import EisenhowerManager, TaskQuadrant
from marvis.study.ebbinghaus import EbbinghausScheduler, calculate_retention
from marvis.study.question_bank import QuestionBankEngine, ProblemType
from marvis.knowledge.transparent_rag import TransparentRAG
from marvis.knowledge.reader_job import ReaderJobWorker, ReaderJobStatus
from marvis.quantum.bloch_math import BlochState, apply_quantum_gate
from marvis.dfir.forensics_sim import DFIRScenarioSimulator
from marvis.agents.cavecrew import CavecrewDelegator


@pytest.fixture
def temp_db(tmp_path):
    return str(tmp_path / "test_memory.db")


@pytest.fixture
def temp_persona(tmp_path):
    return str(tmp_path / "test_persona.json")


class TestMultiTierMemoryAndPersona:
    def test_memory_engine_tiers(self, temp_db):
        engine = MemoryEngine(db_path=temp_db)
        engine.add_working_turn("user", "I am researching quantum key distribution.")
        engine.add_working_turn("assistant", "QKD utilizes quantum superposition.")
        assert len(engine.get_working_memory()) == 2
        
        ep_id = engine.record_episodic_event(
            event_type="milestone",
            description="Completed Bennett-Brassard paper",
            tags=["quantum", "bb84"]
        )
        assert ep_id is not None
        events = engine.list_episodic_events(tag="quantum")
        assert len(events) == 1
        
        engine.store_semantic_fact(
            subject="BB84 Protocol",
            fact="Uses four quantum states in two conjugate bases.",
            tags=["qkd", "bb84"]
        )
        facts = engine.search_semantic_memory("conjugate bases")
        assert len(facts) >= 1

    def test_adaptive_persona_manager(self, temp_persona):
        manager = PersonaManager(storage_path=temp_persona)
        profile = manager.get_profile()
        assert "interests" in profile
        manager.update_interests(["Quantum Computing", "DFIR Forensics"])
        manager.set_learning_style(depth="deep_analogies", pace="accelerated")
        reloaded = manager.get_profile()
        assert "Quantum Computing" in reloaded["interests"]
        assert reloaded["learning_style"]["depth"] == "deep_analogies"


class TestOCDAndWellnessSupport:
    def test_ocd_pattern_detection_and_grounding(self):
        wellness = OCDSupportEngine()
        is_loop, advice = wellness.analyze_interaction_pattern([
            "Did I understand BB84 right? Are you sure?",
            "Can you double check if I am right about BB84?",
            "Are you 100% certain I missed nothing?"
        ])
        assert is_loop is True
        assert "grounding" in advice.lower() or "reassurance" in advice.lower()
        
        grounding = wellness.get_grounding_exercise(GroundingTechnique.FIVE_SENSES)
        assert len(grounding["steps"]) == 5
        
        breathing = wellness.get_grounding_exercise(GroundingTechnique.BOX_BREATHING)
        assert breathing["inhale_seconds"] == 4


class TestEisenhowerMatrix:
    def test_urgency_matrix_sorting(self, temp_db):
        mgr = EisenhowerManager(db_path=temp_db)
        mgr.add_task("Fix urgent firewall vulnerability (DFIR)", urgent=True, important=True)
        mgr.add_task("Deep study: Shor algorithm", urgent=False, important=True)
        matrix = mgr.get_matrix()
        assert len(matrix[TaskQuadrant.Q1_DO_FIRST]) == 1
        assert len(matrix[TaskQuadrant.Q2_SCHEDULE]) == 1


class TestEbbinghausSpacedRepetition:
    def test_ebbinghaus_sm2_retention(self):
        scheduler = EbbinghausScheduler()
        r_day0 = calculate_retention(elapsed_days=0, stability=5.0)
        assert math.isclose(r_day0, 1.0, rel_tol=1e-3)
        
        ease, interval, reps = scheduler.compute_next_interval(
            current_ease=2.5, current_interval=0, repetitions=0, grade=5
        )
        assert reps == 1
        assert interval == 1


class TestQuestionBankAndEvaluation:
    def test_question_bank_generation_and_grading(self):
        engine = QuestionBankEngine()
        mcq = engine.create_question(
            problem_type=ProblemType.MCQ,
            question="What is the result of applying Hadamard gate to |0>?",
            options=["|0>", "|1>", "(|0> + |1>)/sqrt(2)", "(|0> - |1>)/sqrt(2)"],
            correct_answer="(|0> + |1>)/sqrt(2)",
            topic="Quantum Computing"
        )
        eval_correct = engine.evaluate_answer(mcq["id"], "(|0> + |1>)/sqrt(2)")
        assert eval_correct["is_correct"] is True


class TestTransparentRAGAndArxivSmoke:
    def test_transparent_rag_with_real_arxiv_html(self):
        rag = TransparentRAG()
        arxiv_html = """
        <!DOCTYPE html>
        <html><head><title>Quantum Teleportation</title></head><body>
        <div class="header"><h1>Quantum Teleportation</h1><p>arXiv:2401.12345</p></div>
        <section id="abstract"><h2>Abstract</h2><p>Deterministic teleportation with 99.2% fidelity.</p></section>
        <section id="bell"><h2>Bell Analysis</h2><p>Alice performs joint Bell state measurement.</p></section>
        </body></html>
        """
        doc_id = rag.index_html_document(
            html_content=arxiv_html,
            source_url="https://arxiv.org/html/2401.12345v1",
            title="Quantum Teleportation"
        )
        assert doc_id is not None
        result = rag.query_transparent("How does Alice measure qubits?", top_k=2)
        assert len(result["chunks"]) > 0
        assert "Bell state measurement" in result["chunks"][0]["text"]
        assert result["chunks"][0]["similarity_score"] > 0


class TestDeployableReaderJob:
    def test_reader_job_lifecycle(self, tmp_path):
        worker = ReaderJobWorker(storage_dir=str(tmp_path / "reader_vault"))
        job_id = worker.submit_job(
            url="https://example.com/blog/surface-codes",
            job_type="blog",
            raw_text="Surface codes represent quantum error correction architecture with 1% fault tolerance threshold."
        )
        status = worker.get_job_status(job_id)
        assert status["status"] in [
            ReaderJobStatus.COMPLETED.value,
            ReaderJobStatus.PROCESSING.value,
            ReaderJobStatus.COMPLETED,
            ReaderJobStatus.PROCESSING,
        ]
        assert "Surface codes" in status["summary"]


class TestQuantum3DMathAndDFIR:
    def test_quantum_bloch_math(self):
        state_0 = BlochState.from_basis_0()
        coords_0 = state_0.to_cartesian()
        assert math.isclose(coords_0["z"], 1.0, abs_tol=1e-5)
        
        state_plus = apply_quantum_gate(state_0, "H")
        coords_plus = state_plus.to_cartesian()
        assert math.isclose(coords_plus["x"], 1.0, abs_tol=1e-5)

    def test_dfir_scenario_simulator(self):
        sim = DFIRScenarioSimulator()
        scenario = sim.load_scenario("apt29_lateral_movement")
        assert scenario["id"] == "apt29_lateral_movement"
        result = sim.isolate_compromised_node("apt29_lateral_movement", "workstation-03")
        assert result["status"] == "isolated"


class TestCavecrewProtocol:
    def test_cavecrew_delegation_formats(self):
        delegator = CavecrewDelegator()
        inv = delegator.format_investigator_output(
            header="Defs of MemoryEngine",
            matches=[{"path": "marvis/memory/engine.py", "line": 42, "symbol": "MemoryEngine", "note": "Class def"}],
            totals="1 match"
        )
        assert "marvis/memory/engine.py:42" in inv
        bld = delegator.format_builder_output(
            path_range="marvis/memory/engine.py:42-50",
            change="add episodic store method",
            verified=True
        )
        assert "verified: re-read OK" in bld
