import pytest

from marvis.knowledge.research import BlogResearchAggregator
from marvis.knowledge.source_lists import SourceListStore

DEFAULTS = {
    "listA": ["https://a.example/1", "https://a.example/2"],
    "listB": ["https://b.example/1"],
}


def _store(tmp_path) -> SourceListStore:
    return SourceListStore(db_path=str(tmp_path / "test.db"))


def test_seed_defaults_idempotent(tmp_path):
    store = _store(tmp_path)
    first = store.seed_defaults(DEFAULTS)
    second = store.seed_defaults(DEFAULTS)
    assert first == 2
    assert second == 0
    lists = store.list_lists()
    assert len(lists) == 2
    labelled = {l["label"]: l["urls"] for l in lists}
    assert labelled["listA"] == DEFAULTS["listA"]


def test_seed_fork_edit_fork_seed_unchanged(tmp_path):
    store = _store(tmp_path)
    store.seed_defaults(DEFAULTS)
    seed = store.get_by_label("listA")
    forked = store.fork_list(seed["list_id"], "listA (mine)")
    assert forked["is_seed"] is False
    assert forked["urls"] == seed["urls"]

    store.remove_entry(forked["list_id"], "https://a.example/2")
    store.add_entry(forked["list_id"], "https://a.example/3")

    edited = store.get_list(forked["list_id"])
    assert edited["urls"] == ["https://a.example/1", "https://a.example/3"]

    unchanged_seed = store.get_by_label("listA")
    assert unchanged_seed["urls"] == DEFAULTS["listA"]


def test_delete_list_refuses_seed(tmp_path):
    store = _store(tmp_path)
    store.seed_defaults(DEFAULTS)
    seed = store.get_by_label("listA")
    with pytest.raises(ValueError):
        store.delete_list(seed["list_id"])


def test_delete_list_allows_non_seed(tmp_path):
    store = _store(tmp_path)
    created = store.create_list("mine")
    store.delete_list(created["list_id"])
    assert store.get_list(created["list_id"]) is None


def test_as_source_map_feeds_normalize_sources_unchanged(tmp_path):
    store = _store(tmp_path)
    store.seed_defaults(DEFAULTS)
    source_map = store.as_source_map()
    assert source_map == DEFAULTS
    normalized = BlogResearchAggregator._normalize_sources(source_map)
    assert normalized == DEFAULTS


def test_as_source_map_with_list_ids_subset(tmp_path):
    store = _store(tmp_path)
    store.seed_defaults(DEFAULTS)
    list_a = store.get_by_label("listA")
    subset = store.as_source_map([list_a["list_id"]])
    assert subset == {"listA": DEFAULTS["listA"]}


def test_entry_disabled_excluded_from_urls(tmp_path):
    store = _store(tmp_path)
    created = store.create_list("mine")
    store.add_entry(created["list_id"], "https://x/1", enabled=True)
    store.add_entry(created["list_id"], "https://x/2", enabled=False)
    got = store.get_list(created["list_id"])
    assert got["urls"] == ["https://x/1"]
