from marvis.quantum.circuit_store import CircuitStore


def _store(tmp_path) -> CircuitStore:
    return CircuitStore(db_path=str(tmp_path / "test.db"))


def test_create_and_get_round_trip(tmp_path):
    store = _store(tmp_path)
    gates = [
        {"gate": "H", "qubit": 0, "column": 0, "target": None, "param": None, "label": None},
        {"gate": "CNOT", "qubit": 0, "column": 1, "target": 1, "param": None, "label": "link"},
        {"gate": "RY", "qubit": 1, "column": 2, "target": None, "param": 0.5, "label": None},
    ]
    bindings = {"0": "persona-a", "1": "persona-b"}
    created = store.create_circuit("My Circuit", description="d", qubit_count=2, gates=gates, bindings=bindings)
    fetched = store.get_circuit(created["circuit_id"])
    assert fetched["gates"] == gates
    assert fetched["bindings"] == bindings
    # JSON round-trip preserves target/param/column specifically
    cnot = fetched["gates"][1]
    assert cnot["target"] == 1
    assert cnot["column"] == 1
    ry = fetched["gates"][2]
    assert ry["param"] == 0.5


def test_list_circuits_filters_by_session_and_persona(tmp_path):
    store = _store(tmp_path)
    c1 = store.create_circuit("A")
    c2 = store.create_circuit("B")
    store.attach(c1["circuit_id"], persona_id="p1", session_id="s1")
    store.attach(c2["circuit_id"], persona_id="p2", session_id="s1")

    by_session = store.list_circuits(session_id="s1")
    assert {c["circuit_id"] for c in by_session} == {c1["circuit_id"], c2["circuit_id"]}

    by_persona = store.list_circuits(persona_id="p1")
    assert {c["circuit_id"] for c in by_persona} == {c1["circuit_id"]}


def test_update_circuit_partial(tmp_path):
    store = _store(tmp_path)
    created = store.create_circuit("A")
    updated = store.update_circuit(created["circuit_id"], name="Renamed", gates=[{"gate": "X", "qubit": 0, "column": 0}])
    assert updated["name"] == "Renamed"
    assert updated["gates"][0]["gate"] == "X"


def test_delete_circuit(tmp_path):
    store = _store(tmp_path)
    created = store.create_circuit("A")
    store.delete_circuit(created["circuit_id"])
    assert store.get_circuit(created["circuit_id"]) is None


def test_attach_sets_persona_and_session_independently(tmp_path):
    store = _store(tmp_path)
    created = store.create_circuit("A")
    store.attach(created["circuit_id"], persona_id="p1")
    got = store.get_circuit(created["circuit_id"])
    assert got["attached_persona_id"] == "p1"
    assert got["attached_session_id"] is None

    store.attach(created["circuit_id"], session_id="s1")
    got = store.get_circuit(created["circuit_id"])
    assert got["attached_persona_id"] == "p1"
    assert got["attached_session_id"] == "s1"
