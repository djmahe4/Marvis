# Marvis API Reference

This document provides request and response specifications for all endpoints in the Marvis API.

* **Base URL**: `http://localhost:8000`
* **Websocket URI**: `ws://localhost:8000/ws/agents`

---

## 1. Quantum-Inspired Reasoning Loop

### `POST /api/v1/reasoning/superposition`
Spawns a new reasoning session with up to three parallel reasoning branches (hypotheses).

* **Request Body**:
  ```json
  {
    "prompt": "Design a database",
    "candidate_paths": ["Use SQL", "Use NoSQL", "Use NewSQL"]
  }
  ```
* **Response**:
  ```json
  {
    "session_id": "d70c0c7a-9cf7-4fa5-91db-7517ea47f5b2",
    "branches": [
      { "branch_id": "b1", "hypothesis": "Use SQL", "confidence": 0.5, "evidence": [] },
      { "branch_id": "b2", "hypothesis": "Use NoSQL", "confidence": 0.5, "evidence": [] },
      { "branch_id": "b3", "hypothesis": "Use NewSQL", "confidence": 0.5, "evidence": [] }
    ]
  }
  ```

### `POST /api/v1/reasoning/{session_id}/entangle`
Entangles reasoning branches by merging a shared state/context block and updating confidence metrics.

* **Request Body**:
  ```json
  {
    "shared_state": {
      "transaction_rate": "high",
      "acid_guarantees": "strict"
    }
  }
  ```
* **Response**:
  ```json
  {
    "branches": [
      { "branch_id": "b1", "hypothesis": "Use SQL", "confidence": 0.6, "evidence": ["entangled:['acid_guarantees', 'transaction_rate']"] },
      { "branch_id": "b2", "hypothesis": "Use NoSQL", "confidence": 0.6, "evidence": ["entangled:['acid_guarantees', 'transaction_rate']"] },
      { "branch_id": "b3", "hypothesis": "Use NewSQL", "confidence": 0.6, "evidence": ["entangled:['acid_guarantees', 'transaction_rate']"] }
    ]
  }
  ```

### `POST /api/v1/reasoning/{session_id}/measure`
Collapses the superposition of reasoning branches to a single final path via a reviewer decision.

* **Request Body**:
  ```json
  {
    "selected_branch_id": "b1",
    "reviewer": "Lead Architect",
    "rationale": "SQL is preferred to ensure strict transactions."
  }
  ```
* **Response**:
  ```json
  {
    "branch": {
      "branch_id": "b1",
      "hypothesis": "Use SQL",
      "confidence": 0.6,
      "evidence": [
        "entangled:['acid_guarantees', 'transaction_rate']",
        "reviewer:Lead Architect",
        "rationale:SQL is preferred to ensure strict transactions."
      ]
    }
  }
  ```

---

## 2. Active Agent Task Orchestrator

### `POST /api/v1/tasks`
Submits a task to the orchestrator queue for active execution by matched agents.

* **Request Body**:
  ```json
  {
    "capability": "reasoning",
    "payload": {
      "prompt": "Evaluate relational schemas."
    }
  }
  ```
* **Response**:
  ```json
  {
    "task_id": "7ac156f2-bf12-4dca-9271-8bc6a9821213",
    "capability": "reasoning",
    "payload": { "prompt": "Evaluate relational schemas." },
    "status": "queued",
    "assigned_agent": null,
    "result": null
  }
  ```

### `POST /api/v1/tasks/{task_id}/complete`
Allows manually completing a running task (normally completed automatically by the backend).

* **Request Body**:
  ```json
  {
    "result": {
      "response": "Evaluation completed."
    }
  }
  ```
* **Response**:
  ```json
  {
    "task_id": "7ac156f2-bf12-4dca-9271-8bc6a9821213",
    "capability": "reasoning",
    "payload": { "prompt": "Evaluate relational schemas." },
    "status": "completed",
    "assigned_agent": "Quantum Researcher",
    "result": { "response": "Evaluation completed." }
  }
  ```

### `GET /api/v1/tasks/{task_id}`
Retrieves the details and status of a submitted task.

* **Response**:
  ```json
  {
    "task_id": "7ac156f2-bf12-4dca-9271-8bc6a9821213",
    "capability": "reasoning",
    "payload": { "prompt": "Evaluate relational schemas." },
    "status": "completed",
    "assigned_agent": "Quantum Researcher",
    "result": { "response": "Evaluation completed." }
  }
  ```

### `GET /api/v1/tasks`
Lists all known tasks, newest first — including tasks restored from disk after a restart. A task that was `running` when the backend previously stopped is restored as a terminal `interrupted` status (never silently re-fired, never left occupying a concurrency slot forever).

* **Response**: array of the same shape as `GET /api/v1/tasks/{task_id}`.

---

## 3. Quantum Wiki & Temporal Snapshot System

### `GET /api/v1/wiki`
Lists all wiki articles. If `query` is provided, filters matches and amplifies relevance using Grover's search algorithm.

* **Parameters**: `query` (optional string)
* **Response**:
  ```json
  [
    {
      "title": "Qubit",
      "content": "Fundamental unit of quantum info.",
      "entangled_links": [],
      "score": 1.414  // Score is only present when query is filtered & Grover-amplified
    }
  ]
  ```

### `POST /api/v1/wiki`
Creates a new wiki article and automatically captures a temporal snapshot of the state database.

* **Request Body**:
  ```json
  {
    "title": "Pauli-X Gate",
    "content": "A single-qubit rotation gate mapping |0> to |1>.",
    "links": ["Qubit"]
  }
  ```
* **Response**:
  ```json
  {
    "title": "Pauli-X Gate",
    "content": "A single-qubit rotation gate mapping |0> to |1>.",
    "entangled_links": ["Qubit"]
  }
  ```

### `GET /api/v1/timeline`
Retrieves the chronological list of all saved temporal snapshot points.

* **Response**:
  ```json
  [
    {
      "state_id": "6d123b7a-9cf7-4fa5-91db-7517ea47f5b2",
      "data": {
        "Qubit": {
          "title": "Qubit",
          "content": "Fundamental unit of quantum info.",
          "entangled_links": []
        }
      }
    }
  ]
  ```

### `POST /api/v1/timeline/rewind`
Rolls back the wiki database state to the snapshot mapping of the selected `state_id`.

* **Request Body**:
  ```json
  {
    "state_id": "6d123b7a-9cf7-4fa5-91db-7517ea47f5b2"
  }
  ```
* **Response**:
  ```json
  {
    "Qubit": {
      "title": "Qubit",
      "content": "Fundamental unit of quantum info.",
      "entangled_links": []
    }
  }
  ```

---

## 4. Search & CVE Context Pipeline

### `GET /api/v1/search`
Queries `gemini-flash-3.1-lite` directly to define terminology and security jargon.

* **Parameters**: `query` (required string)
* **Response**:
  ```json
  {
    "query": "Qubit",
    "result": "A qubit or quantum bit is the basic unit of quantum information..."
  }
  ```

### `GET /api/v1/cve/{cve_id}`
Fetches the raw, official CVE-5 JSON file data from the GitHub `cvelistV5` repository.

* **Response**:
  ```json
  {
    "dataType": "CVE_RECORD",
    "dataVersion": "5.1",
    "cveMetadata": { "cveId": "CVE-2024-34064" },
    "containers": { "cna": { "descriptions": [...] } }
  }
  ```

### `GET /api/v1/cve/{cve_id}/context`
Fetches a CVE record, extracts references, downloads any related GitHub commit diffs, and parses out description and actual code changes (additions/deletions).

* **Response**:
  ```json
  {
    "cve_id": "CVE-2024-34064",
    "description": "Jinja is an extensible templating engine...",
    "commit_urls": ["https://github.com/pallets/jinja/commit/0668239dc6b44ef38e7a6c9f91f312fd4ca581cb"],
    "diffs": [
      {
        "commit_url": "https://github.com/pallets/jinja/commit/0668239dc6b44ef38e7a6c9f91f312fd4ca581cb",
        "diff_url": "https://github.com/pallets/jinja/commit/0668239dc6b44ef38e7a6c9f91f312fd4ca581cb.diff",
        "files": [
          {
            "file": "src/jinja2/filters.py",
            "removed_lines": [
              "_space_re = re.compile(r\"\\s\", flags=re.ASCII)",
              "..."
            ],
            "added_lines": [
              "_attr_key_re = re.compile(r\"[\\s/>=]\", flags=re.ASCII)",
              "..."
            ]
          }
        ]
      }
    ]
  }
  ```

---

## 5. Git Traversing & Patch Analyzer

### `POST /api/v1/git/traverse`
Traverses repository file paths recursively. Scans a year's directory if the `year` parameter is specified, extracting terms to register in the SQLite search index.

* **Request Body**:
  ```json
  {
    "owner": "CVEProject",
    "repo": "cvelistV5",
    "sha": "main",
    "year": "2026"
  }
  ```
* **Response**:
  ```json
  [
    {
      "id": "CVE-2026-1234",
      "path": "cves/2026/1xxx/CVE-2026-1234.json",
      "keywords": ["2026", "cve", "1xxx"]
    }
  ]
  ```

### `GET /api/v1/git/search`
Queries keywords against local SQLite caches populated via the traverser.

* **Parameters**: `query` (required string)
* **Response**:
  ```json
  [
    {
      "challenge_id": "CVE-2026-1234",
      "keywords": ["2026", "cve", "1xxx"],
      "path": "cves/2026/1xxx/CVE-2026-1234.json"
    }
  ]
  ```

### `POST /api/v1/diff/parse`
Parses a raw unified git diff patch directly, isolating added and removed lines per file.

* **Request Body**:
  ```json
  {
    "raw_diff": "+++ b/src/auth.c\n-char *password = get_input();\n+char *password = secure_sanitize(get_input());"
  }
  ```
* **Response**:
  ```json
  [
    {
      "file": "src/auth.c",
      "removed_lines": ["char *password = get_input();"],
      "added_lines": ["char *password = secure_sanitize(get_input();"]
    }
  ]
  ```

---

## 6. Research Aggregation & Analysis

### `POST /api/v1/research/aggregate`
Fetches one or more source-list documents (GitHub blob/tree/raw URLs), extracts every URL referenced in their content, resolves any RSS/Atom feed URLs into their real entries, deduplicates, groups the result by domain, and correlates domains referenced by more than one distinct source list. Pass `use_default: true` to run against the curated cybersecurity blog/RSS source lists instead of custom `list_urls`; add `source_label` to run just one of those curated sources at a time (recommended — running all of them in one call is slow, since it resolves every RSS feed each list references).

* **Request Body**:
  ```json
  {
    "list_urls": ["https://github.com/netbiosX/CyberSec-Blogs/blob/main/Red-Team.md"],
    "filter_domain": null,
    "persist": true,
    "use_default": false,
    "source_label": null
  }
  ```
* **Response**:
  ```json
  {
    "total": 42,
    "unique": 38,
    "groups": { "krebsonsecurity.com": ["https://krebsonsecurity.com/"] },
    "per_list": { "https://raw.githubusercontent.com/.../Red-Team.md": { "fetched": true, "found": 42 } },
    "feed_entries": { "https://blog.example.com/feed/": [{ "title": "...", "link": "...", "published": "...", "source_feed": "..." }] },
    "correlated_domains": { "medium.com": ["netbiosX/CyberSec-Blogs", "lwkb808/allinfosecnews_sources"] }
  }
  ```

### `GET /api/v1/research/default-sources`
Lists the curated default source lists (label -> raw source URLs) available to `use_default`: `netbiosX/CyberSec-Blogs`, `iNadeemDev/cyber-threat-intel-rss-feeds`, `muchdogesec/awesome_threat_intel_blogs`, `mr-r3b00t/cyber_rss`, `lwkb808/allinfosecnews_sources`, `TalEliyahu/awesome-security-newsletters`.

### `GET /api/v1/research/sources`
Searches previously persisted research sources by URL, domain, or keyword.

* **Parameters**: `query` (optional string)

### `POST /api/v1/research/scrape`
For sites without an RSS/Atom feed: fetches a homepage, discovers likely post links (filtering out nav/tag/subscribe-style links), then extracts each post's title and text using a readability-style heuristic. Requests to the same domain are throttled (minimum delay between fetches) and `robots.txt` is honored before every fetch.

* **Request Body**:
  ```json
  {
    "homepage_url": "https://blog.example.com/",
    "post_limit": 5,
    "persist": false
  }
  ```
* **Response**:
  ```json
  {
    "homepage": "https://blog.example.com/",
    "posts": [
      { "title": "Deep Dive Into Lateral Movement", "link": "https://blog.example.com/post-1", "text": "..." }
    ]
  }
  ```

### `POST /api/v1/research/analyze`
On-command agentic analysis (never automatic): seeds the quantum reasoning loop with a config — either supplied directly or compiled from a Circuit Builder circuit via `/api/v1/circuit/compile` — then dispatches the actual source synthesis to the `Research Scout` agent through the normal task orchestrator (same queueing, rate limiting, and `/ws/agents` broadcast as every other task).

* **Request Body**:
  ```json
  {
    "urls": ["https://example.com/post-1", "https://example.com/post-2"],
    "topic": "recent phishing kit trends",
    "reasoning_config": { "branches": 2, "entanglement_strength": 0.25, "invert": false, "reasoning_depth": 1 }
  }
  ```
* **Response**:
  ```json
  {
    "session_id": "b1e2...",
    "task_id": "7ac1...",
    "branches": [
      { "branch_id": "b1", "hypothesis": "Thematic synthesis of key topics across sources", "confidence": 0.75, "evidence": ["entangled:['reasoning_config', 'urls']"] }
    ]
  }
  ```

---

## 7. Circuit Compilation

### `POST /api/v1/circuit/compile`
Deterministically compiles a placed quantum circuit from the Circuit Builder into a reasoning-loop configuration: no LLM call. `H` gates open superposition branches (capped at the loop's `max_branches`), `CNOT` gates raise `entanglement_strength` (capped at 1.0), any `X` gate sets an `invert` bias flag, and `reasoning_depth` is the longest gate sequence on any single qubit. The resulting config can be passed straight into `/api/v1/research/analyze`.

* **Request Body**:
  ```json
  {
    "circuit": [["H", "H"], ["CNOT"], ["X"]]
  }
  ```
* **Response**:
  ```json
  {
    "branches": 2,
    "entanglement_strength": 0.25,
    "invert": true,
    "reasoning_depth": 2,
    "gate_counts": { "H": 2, "CNOT": 1, "X": 1 }
  }
  ```

---

## 8. Research Sessions & Cluster Board

Disk-persisted, resumable research state. A session captures curated-pipeline step results, the custom aggregate result, scrape results, the on-command analyze result, the applied reasoning config, and its cluster board — everything needed to pause a research pass and resume it later, including after a full backend restart. Returns `503` if persistence is disabled (`MARVIS_PERSIST=0`).

### `POST /api/v1/research/sessions`
Creates a new named session.

* **Request Body**: `{ "name": "APT29 Campaign Review", "reasoning_config": null }`
* **Response**: the full session object (see `GET .../sessions/{id}` below), with empty `step_order`/`clusters`.

### `GET /api/v1/research/sessions`
Lists saved sessions as lightweight summaries — never the full step/scrape/analyze payloads.

* **Response**:
  ```json
  [{ "session_id": "...", "name": "...", "step_count": 2, "cluster_count": 1, "created_at": "...", "updated_at": "..." }]
  ```

### `GET /api/v1/research/sessions/{session_id}`
Loads the full session.

* **Response**:
  ```json
  {
    "session_id": "...", "name": "APT29 Campaign Review",
    "step_order": ["mr-r3b00t/cyber_rss"],
    "step_results": { "mr-r3b00t/cyber_rss": { "total": 42, "unique": 38, "groups": {}, "per_list": {}, "feed_entries": {}, "correlated_domains": {} } },
    "custom_result": null, "scrape_results": {}, "analyze_result": null,
    "reasoning_config": null, "filter_domain": null, "persist_flag": true,
    "clusters": [{ "cluster_id": "...", "name": "Red Team", "color": "teal", "position": 0,
                   "members": [{ "item_value": "https://x/y", "item_kind": "url", "note": null }] }],
    "created_at": "...", "updated_at": "..."
  }
  ```

### `PUT /api/v1/research/sessions/{session_id}`
Partial update — only fields present in the request body are written.

* **Request Body**: any subset of `name`, `reasoning_config`, `custom_result`, `scrape_results`, `analyze_result`, `filter_domain`, `persist_flag`.
* **Response**: the updated full session.

### `DELETE /api/v1/research/sessions/{session_id}`
Deletes a session and cascades to its steps and clusters.

### `POST /api/v1/research/sessions/{session_id}/steps`
Durably records one curated-pipeline (or custom) step's result, upserting in place if that `source_label` was already run. `POST /api/v1/research/aggregate` also calls this automatically when both `session_id` and `use_default`+`source_label` are supplied — this endpoint exists for the custom-list path and direct use.

* **Request Body**: `{ "source_label": "mr-r3b00t/cyber_rss", "result": { ... AggregateResult ... } }`
* **Response**: `{ "step_order": [...], "step_index": 0 }`

### `DELETE /api/v1/research/sessions/{session_id}/steps/{source_label}`
Removes one step (e.g. to re-run it from scratch). Note: `source_label` may itself contain `/` (e.g. `mr-r3b00t/cyber_rss`), so this route uses a path-matching parameter — pass the label unencoded.

* **Response**: `{ "step_order": [...] }`

### `GET /api/v1/research/sessions/{session_id}/clusters`
Lists the cluster board for a session.

### `POST /api/v1/research/sessions/{session_id}/clusters`
Creates a cluster.

* **Request Body**: `{ "name": "Red Team", "color": "teal", "position": 0 }`

### `PATCH /api/v1/research/clusters/{cluster_id}`
Renames/recolors/reorders a cluster — all fields optional.

### `DELETE /api/v1/research/clusters/{cluster_id}`
Deletes a cluster and its memberships.

### `POST /api/v1/research/clusters/{cluster_id}/members`
Assigns a source (URL or domain) to a cluster — what a drag-and-drop onto a cluster column calls. Pass `from_cluster_id` to move an item between two clusters atomically in one request, instead of a delete-then-add pair that could half-fail and lose it.

* **Request Body**: `{ "item_value": "https://x/y", "item_kind": "url", "from_cluster_id": null }`
* **Response**: the refreshed cluster (with its current `members`).

### `DELETE /api/v1/research/clusters/{cluster_id}/members`
Removes a source from a cluster — what dropping it back on "Unassigned" calls.

* **Parameters**: `item_value` (required query string)

---

## 9. Live WebSockets Connection

### `WS /ws/agents`
Initiate a WebSocket handshake to stream system and agent loop event changes.

* **Event JSON Payload Sent by Server**:
  * **Submitted**: `{"type": "task_queued", "task_id": "...", "task": {...}}`
  * **Running**: `{"type": "task_running", "task_id": "...", "task": {...}}`
  * **Completed**: `{"type": "task_completed", "task_id": "...", "task": {...}}`
