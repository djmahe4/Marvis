#!/usr/bin/env python
"""Single-command dev launcher for Marvis: sets up .env, validates config,
installs frontend deps if missing, and boots both the FastAPI backend
(uvicorn --reload) and the Vite frontend dev server together.

Usage:
    uv run python dev.py
"""
from __future__ import annotations

import os
import shutil
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent
FRONTEND_DIR = REPO_ROOT / "frontend"
ENV_EXAMPLE_PATH = REPO_ROOT / ".env.example"
ENV_PATH = REPO_ROOT / ".env"

ENV_EXAMPLE_CONTENTS = """# Copy this file to .env and fill in your values.
# .env is gitignored -- never commit real keys.

# --- Google GenAI ---
# Required for LLM-backed features (reasoning branches, research analysis,
# terminology search). Without it, marvis/main.py falls back to a dummy key
# and LLM calls will fail at request time with a confusing error, so set
# this before you need those features.
GEMINI_API_KEY=your-primary-key-here

# Optional fallback key -- the GenAIClient rotates to this automatically if
# the primary key fails or is exhausted.
GEMINI_API_KEY_SECONDARY=

# --- GitHub ---
# Optional, but strongly recommended: the research aggregator and git-tree
# traversal hit the GitHub REST API, which is rate-limited hard for
# unauthenticated requests (60/hr vs 5000/hr with a token).
GITHUB_TOKEN=

# --- Disk persistence ---
# Path to the SQLite database used for every persisted store (wiki,
# temporal snapshots, reasoning timeline, task queue, research sessions,
# clusters). Relative paths resolve from the process's working directory.
MARVIS_DB_PATH=cve_memory.db

# Root directory for non-SQLite persisted artefacts (e.g. uploaded ingest
# images land under MARVIS_DATA_DIR/uploads/YYYY/MM/). Relative paths
# resolve from the process's working directory.
MARVIS_DATA_DIR=marvis_data

# Set to 0 to disable all disk persistence and run fully in-memory (matches
# the original pre-persistence behavior). Defaults to enabled.
MARVIS_PERSIST=1

# --- Ports ---
# Used by dev.py to boot both servers, and by the frontend (via VITE_API_PORT)
# to know where to reach the backend.
MARVIS_BACKEND_PORT=8000
MARVIS_FRONTEND_PORT=5173
"""


def _ensure_env_files() -> None:
    if not ENV_EXAMPLE_PATH.exists():
        ENV_EXAMPLE_PATH.write_text(ENV_EXAMPLE_CONTENTS, encoding="utf-8")
        print(f"[dev] Created {ENV_EXAMPLE_PATH.name}")

    if not ENV_PATH.exists():
        shutil.copyfile(ENV_EXAMPLE_PATH, ENV_PATH)
        print(f"[dev] Created {ENV_PATH.name} from {ENV_EXAMPLE_PATH.name} -- fill in your API keys before using LLM features.")


def _load_dotenv() -> None:
    from dotenv import load_dotenv

    load_dotenv(dotenv_path=ENV_PATH, override=False)


def _validate_config() -> None:
    gemini_key = os.environ.get("GEMINI_API_KEY", "")
    if not gemini_key or gemini_key == "your-primary-key-here":
        print(
            "[dev] WARNING: GEMINI_API_KEY is not set (or still the placeholder). "
            "The backend will boot fine, but any LLM-backed request (reasoning, "
            "research analysis, search) will fail at request time. "
            "Set it in .env to enable those features."
        )
    if not os.environ.get("GITHUB_TOKEN"):
        print(
            "[dev] Note: GITHUB_TOKEN is not set. The research aggregator will still "
            "work but is rate-limited much harder against the GitHub API without one."
        )


def _npm_executable() -> str:
    # On Windows npm is a shell script; the actual executable Popen can run
    # is npm.cmd. shutil.which("npm") can resolve to the non-executable
    # script depending on PATHEXT ordering, so prefer npm.cmd explicitly.
    npm = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm:
        print("[dev] ERROR: npm not found on PATH. Install Node.js first.", file=sys.stderr)
        sys.exit(1)
    return npm


def _ensure_frontend_deps() -> None:
    if not (FRONTEND_DIR / "node_modules").exists():
        print("[dev] frontend/node_modules missing -- running npm install...")
        result = subprocess.run([_npm_executable(), "install"], cwd=FRONTEND_DIR)
        if result.returncode != 0:
            print("[dev] ERROR: npm install failed.", file=sys.stderr)
            sys.exit(1)


def _stream_output(process: subprocess.Popen, prefix: str) -> None:
    assert process.stdout is not None
    for line in process.stdout:
        print(f"[{prefix}] {line.rstrip()}")


def _terminate_process_tree(process: subprocess.Popen, name: str) -> None:
    """Kill a process and any children it spawned.

    uvicorn --reload spawns a child reloader process, so a plain
    process.terminate() on the parent orphans the actual server -- it keeps
    running (and keeps the port bound) after this script exits. Same risk
    for `npm run dev`, which spawns a `vite` child on some platforms.
    """
    if process.poll() is not None:
        return

    if os.name == "nt":
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(process.pid)],
                capture_output=True,
                check=False,
            )
        except Exception as e:
            print(f"[dev] Failed to taskkill {name} (pid {process.pid}): {e}")
    else:
        try:
            pgid = os.getpgid(process.pid)
            os.killpg(pgid, signal.SIGTERM)
            time.sleep(2)
            if process.poll() is None:
                os.killpg(pgid, signal.SIGKILL)
        except Exception as e:
            print(f"[dev] Failed to kill process group for {name} (pid {process.pid}): {e}")
            process.terminate()


def main() -> None:
    _ensure_env_files()
    _load_dotenv()
    _validate_config()
    _ensure_frontend_deps()

    backend_port = os.environ.get("MARVIS_BACKEND_PORT", "8000")
    frontend_port = os.environ.get("MARVIS_FRONTEND_PORT", "5173")

    backend_env = os.environ.copy()
    frontend_env = os.environ.copy()
    frontend_env["VITE_API_PORT"] = backend_port

    popen_kwargs: dict = dict(
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )
    if os.name == "nt":
        popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        popen_kwargs["start_new_session"] = True

    print(f"[dev] Starting backend on port {backend_port}...")
    backend_process = subprocess.Popen(
        [
            sys.executable, "-m", "uvicorn", "marvis.main:app",
            "--reload", "--port", backend_port,
        ],
        cwd=REPO_ROOT,
        env=backend_env,
        **popen_kwargs,
    )

    print(f"[dev] Starting frontend on port {frontend_port}...")
    frontend_process = subprocess.Popen(
        [_npm_executable(), "run", "dev", "--", "--port", frontend_port],
        cwd=FRONTEND_DIR,
        env=frontend_env,
        **popen_kwargs,
    )

    backend_thread = threading.Thread(target=_stream_output, args=(backend_process, "backend"), daemon=True)
    frontend_thread = threading.Thread(target=_stream_output, args=(frontend_process, "frontend"), daemon=True)
    backend_thread.start()
    frontend_thread.start()

    try:
        while True:
            if backend_process.poll() is not None:
                print(f"[dev] Backend exited (code {backend_process.returncode}). Shutting down frontend...")
                break
            if frontend_process.poll() is not None:
                print(f"[dev] Frontend exited (code {frontend_process.returncode}). Shutting down backend...")
                break
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\n[dev] Ctrl+C received. Shutting down...")
    finally:
        _terminate_process_tree(backend_process, "backend")
        _terminate_process_tree(frontend_process, "frontend")
        print("[dev] Stopped.")


if __name__ == "__main__":
    main()
