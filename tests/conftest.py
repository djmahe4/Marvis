# tests/conftest.py
"""Isolates the test suite from the developer's real cve_memory.db.

Set at MODULE TOP LEVEL — pytest imports conftest.py before any test module,
so this lands before `marvis.main` (which does module-level persistence
restore on import) is ever imported. Without this, tests would read/write
whatever the developer has actually accumulated on disk, e.g. breaking the
"exactly 3 articles" assertions in test_main.py.
"""
import os
import tempfile

_tmp_dir = tempfile.mkdtemp(prefix="marvis-test-db-")
os.environ["MARVIS_DB_PATH"] = os.path.join(_tmp_dir, "test_cve_memory.db")
os.environ["MARVIS_DATA_DIR"] = os.path.join(_tmp_dir, "test_marvis_data")
os.environ["MARVIS_PERSIST"] = "0"
