from marvis.agents.persona_store import PersonaStore

SEED_DEFS = [
    {"name": "Quantum Researcher", "model": "gemma-4-31b-it", "system_prompt": "Think.", "capabilities": ["reasoning"]},
    {"name": "Security Analyst", "model": "gemma-4-27b-a4b", "capabilities": ["security"]},
]


def _store(tmp_path) -> PersonaStore:
    return PersonaStore(db_path=str(tmp_path / "test.db"))


def test_seed_defaults_idempotent_across_two_runs(tmp_path):
    store = _store(tmp_path)
    first = store.seed_defaults(SEED_DEFS)
    second = store.seed_defaults(SEED_DEFS)
    assert first == 2
    assert second == 0
    assert len(store.list_personas()) == 2


def test_create_get_update_delete(tmp_path):
    store = _store(tmp_path)
    created = store.create_persona("Custom", "model-x", system_prompt="hi", capabilities=["research"])
    assert created["is_seed"] is False
    fetched = store.get_persona(created["persona_id"])
    assert fetched["name"] == "Custom"
    by_name = store.get_by_name("Custom")
    assert by_name["persona_id"] == created["persona_id"]

    updated = store.update_persona(created["persona_id"], system_prompt="updated")
    assert updated["system_prompt"] == "updated"

    store.delete_persona(created["persona_id"])
    assert store.get_persona(created["persona_id"]) is None


def test_delete_archives_seed_instead_of_hard_delete(tmp_path):
    store = _store(tmp_path)
    store.seed_defaults(SEED_DEFS)
    seed = store.get_by_name("Quantum Researcher")
    store.delete_persona(seed["persona_id"])
    still_there = store.get_persona(seed["persona_id"])
    assert still_there is not None
    assert still_there["archived"] is True
    assert seed["persona_id"] not in {p["persona_id"] for p in store.list_personas()}
    assert seed["persona_id"] in {p["persona_id"] for p in store.list_personas(include_archived=True)}


def test_fork_persona_sets_is_seed_false(tmp_path):
    store = _store(tmp_path)
    store.seed_defaults(SEED_DEFS)
    seed = store.get_by_name("Quantum Researcher")
    forked = store.fork_persona(seed["persona_id"], "Quantum Researcher (copy)")
    assert forked["is_seed"] is False
    assert forked["name"] == "Quantum Researcher (copy)"
    assert forked["model"] == seed["model"]
    # editing the fork must not touch the seed
    store.update_persona(forked["persona_id"], system_prompt="forked prompt")
    assert store.get_persona(seed["persona_id"])["system_prompt"] != "forked prompt"


def test_beliefs_round_trip(tmp_path):
    store = _store(tmp_path)
    persona = store.create_persona("P", "m")
    store.save_belief(persona["persona_id"], "topic", {"a": 1}, confidence=0.7, source="test")
    beliefs = store.load_beliefs(persona["persona_id"])
    assert beliefs["topic"]["value"] == {"a": 1}
    assert beliefs["topic"]["confidence"] == 0.7


def test_interactions_logged_and_listed_most_recent_first(tmp_path):
    store = _store(tmp_path)
    persona = store.create_persona("P", "m")
    store.log_interaction(persona["persona_id"], kind="task", ref_id="t1", topic="research", prompt="hi", outcome={"ok": True})
    store.log_interaction(persona["persona_id"], kind="task", ref_id="t2")
    interactions = store.list_interactions(persona["persona_id"])
    assert len(interactions) == 2
    assert interactions[0]["ref_id"] == "t2"


def test_bump_competence_clamps_0_to_1(tmp_path):
    store = _store(tmp_path)
    persona = store.create_persona("P", "m")
    result = store.bump_competence(persona["persona_id"], "research", 10.0)
    assert result["score"] == 1.0
    result = store.bump_competence(persona["persona_id"], "research", -10.0)
    assert result["score"] == 0.0
    assert result["samples"] == 2
    scores = store.competence(persona["persona_id"])
    assert scores[0]["topic"] == "research"
