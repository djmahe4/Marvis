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

### `GET /api/v1/wiki/vault`
Lists the full Wiki Vault folder tree — durable, disk-persisted (`MARVIS_DATA_DIR/vault/*.md`), distinct from the flat `/api/v1/wiki` above.

* **Response**:
  ```json
  {
    "documents": [
      {
        "id": "Research/Phishing Trends",
        "folder": "Research",
        "title": "Phishing Trends",
        "content": "---\ntags: [phishing]\n---\n\n# Phishing Trends\n...",
        "body": "# Phishing Trends\n...",
        "frontmatter": { "tags": ["phishing"], "sources": ["https://..."], "session_id": "...", "chaos": { "branches": 3, "entanglement_strength": 0.1 } },
        "headings": ["Phishing Trends"],
        "wikilinks": [],
        "updated_at": "2026-08-04T15:10:58+00:00"
      }
    ],
    "folders": ["/", "Research"]
  }
  ```

### `POST /api/v1/wiki/vault/save`
Creates or overwrites a vault document. `tags`/`sources`/`session_id`/`chaos` are merged into the document's YAML frontmatter (creating a frontmatter block if `content` doesn't already have one) before it's written to disk.

* **Request Body**:
  ```json
  {
    "folder": "Research",
    "title": "Phishing Trends",
    "content": "# Phishing Trends\n...",
    "tags": ["phishing", "threat-intel"],
    "sources": ["https://example.com/post-1"],
    "session_id": "b1e2...",
    "chaos": { "branches": 3, "entanglement_strength": 0.1 }
  }
  ```
* **Response**: the saved document (same shape as one entry in `GET /api/v1/wiki/vault`'s `documents[]`).

### `GET /api/v1/wiki/vault/tags`
Lists every distinct tag used across vault documents — backs the library sidebar's tag filter.

* **Response**: `["phishing", "threat-intel"]`

### `GET /api/v1/wiki/vault/search`
Searches vault documents by title/body text, tag, and/or last-updated date, Grover-amplified when a text query is given.

* **Parameters**: `query` (optional string), `tags` (optional comma-separated string), `since` (optional ISO date string)
* **Response**: array of documents (same shape as `GET /api/v1/wiki/vault`'s `documents[]`), each with a `score`.

### `DELETE /api/v1/wiki/vault/{doc_id}`
Deletes a vault document (in-memory and its `.md` file on disk). `doc_id` may contain `/` (folder-qualified), so this route uses a path-matching parameter.

* **Response**: `{ "deleted": "Research/Phishing Trends" }`

### `GET /api/v1/wiki/mentions`
Returns `@mention` autocomplete candidates (folders, documents, headings) against the Wiki Vault, used by the `@`-mention input in chat and analysis prompts.

* **Parameters**: `q` (optional string)
* **Response**: `[{ "type": "document", "label": "@Research/Phishing Trends", "value": "@Research/Phishing Trends" }]`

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
Queries `gemini-3.1-flash-lite` directly to define terminology and security jargon.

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

### `GET /api/v1/research/index`
A merged, browsable view of every source list (curated defaults plus user-owned) and the persisted sources gathered from them so far — backs the Research Workspace's Sources drawer. Read-only; nothing new is fetched.

* **Response**:
  ```json
  {
    "default_lists": [{ "list_id": null, "name": "mr-r3b00t/cyber_rss", "entries": [{ "url": "..." }], "is_seed": true }],
    "user_lists": [{ "list_id": "...", "label": "My Custom Sources", "entries": [...], "is_seed": false }],
    "domain_counts": { "krebsonsecurity.com": 12 },
    "total_sources": 42
  }
  ```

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

## 7. Research Chat & Grounded Dork Search

Chat-first research workspace: multi-turn session chat with an optional one-shot Google-dorking + search-grounded pass per turn, plus saving selected turns into the Wiki Vault (§3). Chat turns are disk-persisted alongside the session (`research_chat_turns`, cascade-deleted with the session).

### `GET /api/v1/research/sessions/{session_id}/chat`
Lists all chat turns for a session, oldest first.

* **Response**:
  ```json
  [
    { "turn_id": "...", "session_id": "...", "role": "user", "content": "...", "meta": null, "created_at": "..." },
    {
      "turn_id": "...", "session_id": "...", "role": "assistant",
      "content": "...",
      "meta": {
        "dork_queries": ["site:krebsonsecurity.com phishing kit 2026", "..."],
        "executed_queries": ["phishing kit trends 2026"],
        "citations": [{ "uri": "https://...", "title": "...", "domain": "krebsonsecurity.com" }],
        "usage": { "prompt": 812, "candidates": 340, "total": 1152 },
        "model": "gemini-2.5-flash",
        "temperature": 0.7,
        "compression": { "count": 0, "avg_ratio": 1.0, "last_ratio": 1.0 }
      },
      "created_at": "..."
    }
  ]
  ```

### `POST /api/v1/research/sessions/{session_id}/chat`
Posts one user message and returns the assistant's reply. When `use_search` is true, the turn runs the one-shot dork+ground pass (`generate_dorks` → single `google_search`-grounded call) instead of a plain reply, and `meta` on the returned assistant turn carries the transparency payload above. `reasoning_config` (falling back to the session's applied config) maps `branches`/`entanglement_strength` onto the dork count and sampling temperature — the same knobs `/api/v1/research/analyze` reads.

History longer than the recent-context window (12 turns) isn't simply truncated: older turns are folded into one turn via PQDC compression followed by a single LLM summarization call (`condense_history`), so long-running threads stay coherent without the prompt growing unbounded.

* **Request Body**:
  ```json
  { "message": "Run a background dork sweep on recent phishing kit trends", "use_search": true, "reasoning_config": null }
  ```
* **Response**: the newly created assistant turn (same shape as one entry above).
* **Errors**: `404` if the session doesn't exist; `429` if the grounding model's daily RPD budget (20/day for `gemini-2.5-flash`) is exhausted; `502` if the model call fails outright.

### `POST /api/v1/research/dork`
Standalone one-shot dork+ground search, outside any chat thread.

* **Request Body**: `{ "topic": "recent phishing kit trends", "sources": ["https://example.com/post-1"], "count": 5 }`
* **Response**: same `meta` shape as the chat endpoint's transparency payload, plus `"answer"`.
* **Errors**: same `429`/`502` semantics as above.

### `POST /api/v1/research/sessions/{session_id}/save-entry`
Composes selected chat turns (or the whole thread, if `turn_ids` is omitted) into a Wiki Vault document. Citations and dork queries collected from every turn's `meta` are stamped into the frontmatter as `sources`/`dork_queries`, alongside `tags`, `session_id`, and the session's `chaos` params (`branches`/`entanglement_strength`).

* **Request Body**: `{ "title": "Phishing Trends Q3", "folder": "Research", "tags": ["phishing"], "content": null, "turn_ids": [] }`
* **Response**: the saved vault document (same shape as `POST /api/v1/wiki/vault/save`'s response).

---

## 8. Circuit Compilation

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

## 9. Research Sessions & Cluster Board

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

## 10. Personas (Agents that Evolve)

Personas are disk-persisted agent definitions with system prompts, evolving beliefs, interaction history, and per-topic competence tracking. The 5 seeded personas (`Quantum Researcher`, `Security Analyst`, `Knowledge Curator (Fast)`, `Knowledge Curator`, `Research Scout`) are forked into user-editable copies.

### `GET /api/v1/personas`
Lists all personas (include archived: `?include_archived=true`).

* **Response**:
  ```json
  [
    {
      "persona_id": "uuid",
      "name": "Quantum Researcher",
      "model": "gemma-4-31b-it",
      "system_prompt": "You are the Quantum Researcher...",
      "capabilities": ["reasoning", "code", "quantum"],
      "requests_per_minute": 15,
      "requests_per_day": 1500,
      "color": "#22d3ee",
      "is_seed": true,
      "archived": false,
      "created_at": "...",
      "updated_at": "..."
    }
  ]
  ```

### `POST /api/v1/personas`
Create a new persona.

* **Request Body**: `{ "name": "My Custom Agent", "model": "gemini-3.1-flash-lite", "system_prompt": "...", "capabilities": [...], "color": "#..." }`

### `GET /api/v1/personas/{id}` · `PATCH /api/v1/personas/{id}` · `DELETE /api/v1/personas/{id}`
Detail, update (partial), delete (archives if seed).

### `POST /api/v1/personas/{id}/fork`
Fork a seed persona into an editable copy.

### `GET /api/v1/personas/{id}/interactions` · `GET /api/v1/personas/{id}/beliefs` · `GET /api/v1/personas/{id}/competence`
Evolution log (task/branch/measurement/ingest events), accumulated beliefs (JSON values + confidence), and topic → competence score mapping.

### `POST /api/v1/personas/reload`
Rebuild the agent registry from the database (no restart needed).

---

## 11. Quantum Circuits (Persona Reasoning DNA)

Circuits are disk-persisted gate grids (qubit lanes, gates at column positions, optional persona bindings per lane). Each lane's gates map to reasoning loop parameters: H → branches, CNOT → entanglement, X → adversarial stance, RY → intensity, MEASURE → requires HITL.

### `GET /api/v1/circuits` · `POST /api/v1/circuits`
List and create circuits.

* **Request Body**: `{ "name": "...", "qubit_count": 3, "gates": [...], "bindings": {"0": "persona_id"} }`
* **Gates format**: `[{"gate": "H", "qubit": 0, "column": 0, "target": null, "param": null, "label": null}, ...]`

### `GET /api/v1/circuits/{id}` · `PUT /api/v1/circuits/{id}` · `DELETE /api/v1/circuits/{id}`
Load, update gates/bindings, delete.

### `POST /api/v1/circuits/{id}/compile`
Compile a persisted circuit → rich configuration with lanes breakdown, requires_hitl, etc.

* **Response**: superset of legacy config, adds `qubit_count`, `columns`, `lanes[]`, `entanglement_pairs[]`, `measurement_columns[]`, `requires_hitl`.

### `POST /api/v1/circuit/compile` (legacy)
**Unchanged**: `{"circuit": [["H"],["CNOT"],["X"]]}` → `{"branches": 1, "entanglement_strength": 0.25, "invert": true, "reasoning_depth": 1, "gate_counts": {...}}`. Back-compat guaranteed for existing tests.

### `POST /api/v1/circuits/{id}/run`
Execute a circuit: column-by-column reasoning loop, one task submitted per bound lane (routed to that persona), broadcasts per-column WS events.

* **Request Body**: `{ "topic": "recent phishing kit trends", "urls": [...], "ingest_ids": [...] }`

---

## 12. Source Lists (User-Owned & Seeded)

User-customizable source lists, with the 9 curated cybersecurity sources seeded as read-only examples (forkable into editable copies).

### `GET /api/v1/source-lists` · `POST /api/v1/source-lists`
List (includes seeds) and create.

* **Request Body**: `{ "label": "My Custom Sources", "urls": [...], "description": "..." }`
* **Response** includes `entries[]` and `is_seed` flag.

### `GET /api/v1/source-lists/{id}` · `PATCH /api/v1/source-lists/{id}` · `DELETE /api/v1/source-lists/{id}`
Detail, update (name/description), delete (refused for seeds).

### `POST /api/v1/source-lists/{id}/fork`
Adopt a seed list as a new editable copy.

### `POST /api/v1/source-lists/{id}/entries` · `PATCH /api/v1/source-lists/{id}/entries` · `DELETE /api/v1/source-lists/{id}/entries`
Add/update/remove individual URLs within a list.

---

## 13. Ingest (Universal Input)

Text, images, URLs, or GitHub source lists; stored to disk (images in `marvis_data/uploads/YYYY/MM/`), indexed by SQLite, dispatchable to downstream actions (analyze, add to source list, seed circuit).

### `POST /api/v1/ingest`
Multipart: `kind`, `text`, `url`, `file`, `title`, `session_id`.

### `GET /api/v1/ingest` · `GET /api/v1/ingest/{id}`
List (with filters: `?session_id=`, `?kind=text|image|url`) and detail.

### `GET /api/v1/ingest/{id}/file`
`FileResponse` for stored images (safe path traversal checks).

### `DELETE /api/v1/ingest/{id}`
Delete row and unlink file.

### `POST /api/v1/ingest/{id}/dispatch`
Dispatch to downstream: `{action: "analyze" | "add_to_list" | "seed_circuit", ...}`.

---

## 14. Study (Stubs: Ebbinghaus, Eisenhower, Pomodoro)

Reserved tables and pure scheduler functions; no UI this phase.

### `GET/POST /api/v1/study/reviews` · `POST /api/v1/study/reviews/{id}/grade`
SM-2 spaced-repetition review items (stub).

### `GET/POST /api/v1/study/priorities`
Eisenhower quadrant (urgent×important, stub).

### `POST /api/v1/study/focus`
Pomodoro focus session tracking (stub).

---

## 15. GenAI Model Metrics

### `GET /api/v1/genai/rpd/{model}` 
Current RPD usage for a model.

* **Response**: `{"model": "gemma-4-31b-it", "current": 150, "limit": 1500}`

### `GET /api/v1/genai/list_models`
List all available models.

---

## 16. Persistent Logs

### `GET /api/v1/logs`
Reads the last N log lines from `marvis.log` on disk — persists task/reasoning/websocket events across backend restarts.

* **Parameters**: `limit` (optional int, default 50)
* **Response**:
  ```json
  [
    "[2026-07-26 04:28:32] Task 7ac1... submitted: research capability",
    "[2026-07-26 04:28:35] Task 7ac1... running: Research Scout (gemini-3.1-flash-lite)",
    "[2026-07-26 04:28:42] Task 7ac1... completed: Synthesis of 42 sources"
  ]
  ```

---

## 17. Live WebSockets Connection

### `WS /ws/agents`
Initiate a WebSocket handshake to stream system and agent loop event changes.

* **Event JSON Payload Sent by Server**:
  * **Submitted**: `{"type": "task_queued", "task_id": "...", "task": {...}}`
  * **Running**: `{"type": "task_running", "task_id": "...", "task": {...}}`
  * **Completed**: `{"type": "task_completed", "task_id": "...", "task": {...}}`

---

## 18. Voice & Speech Processing Engine

### `POST /api/v1/voice/transcribe`
Transcribes uploaded audio files or base64 streams using local OpenAI Whisper (`whisper-base`, `whisper-turbo`) with spectral confidence scoring, vocabulary level breakdown, and phonetic IPA feedback.

* **Request Body**:
  ```json
  {
    "audio_base64": "<base64-pcm-or-wav>",
    "mime_type": "audio/wav",
    "language": "en",
    "model": "whisper-large-v3"
  }
  ```
* **Response**:
  ```json
  {
    "text": "Quantum teleportation protocol analysis.",
    "language": "en",
    "confidence": 0.96,
    "vocabulary_feedback": [
      { "word": "teleportation", "cefr_level": "C1", "suggestion": "Stress third syllable" }
    ],
    "pronunciation_feedback": [
      { "word": "teleportation", "phonetic_ipa": "/ˌtɛlɪpɔːˈteɪʃən/", "accuracy_score": 0.96 }
    ],
    "model": "whisper-base"
  }
  ```

### `POST /api/v1/voice/synthesize`
Synthesizes speech with IPA phoneme guidance.

### `GET /api/v1/voice/settings`
Returns supported STT models, TTS voices, and audio capabilities.

---

## 19. Cognitive Wellness & Grounding

### `GET /api/v1/wellness/grounding?technique=five_senses`
Returns step-by-step 5-4-3-2-1 sensory grounding, 4-7-8 box breathing timers, or CBT cognitive reframing prompts.

### `POST /api/v1/wellness/pattern-check`
Analyzes recent interaction patterns to detect cognitive loops or obsessive reassurance-seeking behavior.

---

## 20. Reader Jobs & Robots.txt Ingestion

### `POST /api/v1/reader/deploy`
Asynchronously ingests blogs, external documentation, or arXiv HTML5 papers (`https://arxiv.org/html/...`), respecting `robots.txt` rules and falling back gracefully to user-provided manual text.

* **Request Body**:
  ```json
  {
    "url": "https://arxiv.org/html/2403.99999v1",
    "job_type": "arxiv",
    "raw_text": null
  }
  ```
* **Response**:
  ```json
  {
    "job_id": "job_1724750000",
    "status": "pending"
  }
  ```

### `GET /api/v1/reader/jobs/{job_id}`
Returns job status, progress %, generated Ebbinghaus flashcards, and compiled WikiVault markdown path.

### `GET /api/v1/reader/jobs`
Returns the list of all active, queued, and completed reader jobs along with their extracted card counts and metadata.

* **Response**:
  ```json
  [
    {
      "job_id": "job_a1b2c3d4e5f6",
      "title": "Article: 2403.05530",
      "url": "https://arxiv.org/html/2403.05530",
      "job_type": "paper",
      "status": "completed",
      "progress": 100,
      "summary": "Key technical findings and architectural breakdown...",
      "flashcards": [
        {
          "front": "What is the primary breakthrough in this architecture?",
          "back": "Near-linear scaling with localized self-attention blocks."
        }
      ],
      "wiki_path": "wiki_vault/paper_2403_05530_a1b2c3.md",
      "created_at": "2026-08-27T17:22:00Z",
      "error": null
    }
  ]
  ```

---

## 21. Episodic & Semantic Memory

### `GET /api/v1/memory/persona`
Retrieves the user's persistent learning persona, cognitive depth, and preferred analogy domains.

### `POST /api/v1/memory/persona`
Updates user learning style and analogy domains.

### `GET /api/v1/memory/search?q={query}`
Searches persistent semantic facts stored across sessions.

