from pathlib import Path

from marvis.knowledge.ingest_store import IngestStore


def _store(tmp_path) -> IngestStore:
    return IngestStore(db_path=str(tmp_path / "test.db"), data_dir=tmp_path / "data")


def test_save_text_and_url(tmp_path):
    store = _store(tmp_path)
    text_item = store.save_text("hello world", title="note")
    assert text_item["kind"] == "text"
    assert text_item["body"] == "hello world"

    url_item = store.save_url("https://example.com", title="link")
    assert url_item["kind"] == "url"
    assert url_item["url"] == "https://example.com"


def test_save_image_lands_under_data_dir(tmp_path):
    store = _store(tmp_path)
    item = store.save_image("photo.png", b"\x89PNG-fake-bytes", "image/png", title="Photo")
    assert item["kind"] == "image"
    assert item["file_path"] is not None
    # POSIX-relative path under uploads/<YYYY>/<MM>/
    assert item["file_path"].startswith("uploads/")
    assert "\\" not in item["file_path"]

    abs_path = store.absolute_path(item)
    assert abs_path is not None
    assert abs_path.exists()
    assert abs_path.read_bytes() == b"\x89PNG-fake-bytes"
    data_dir = (tmp_path / "data").resolve()
    assert data_dir in abs_path.parents


def test_absolute_path_rejects_doctored_path_traversal(tmp_path):
    store = _store(tmp_path)
    # Simulate a doctored DB row trying to escape DATA_DIR.
    doctored = {"file_path": "../../../../etc/passwd"}
    assert store.absolute_path(doctored) is None


def test_absolute_path_returns_none_when_no_file_path(tmp_path):
    store = _store(tmp_path)
    item = store.save_text("no file here")
    assert store.absolute_path(item) is None


def test_list_and_get_items(tmp_path):
    store = _store(tmp_path)
    store.save_text("a", session_id="s1")
    store.save_text("b", session_id="s2")
    all_items = store.list_items()
    assert len(all_items) == 2
    scoped = store.list_items(session_id="s1")
    assert len(scoped) == 1

    fetched = store.get_item(scoped[0]["ingest_id"])
    assert fetched["body"] == "a"


def test_delete_item_unlinks_file(tmp_path):
    store = _store(tmp_path)
    item = store.save_image("photo.png", b"data", "image/png")
    abs_path = store.absolute_path(item)
    assert abs_path.exists()

    store.delete_item(item["ingest_id"])
    assert not abs_path.exists()
    assert store.get_item(item["ingest_id"]) is None
