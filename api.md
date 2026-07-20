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

## 6. Live WebSockets Connection

### `WS /ws/agents`
Initiate a WebSocket handshake to stream system and agent loop event changes.

* **Event JSON Payload Sent by Server**:
  * **Submitted**: `{"type": "task_queued", "task_id": "...", "task": {...}}`
  * **Running**: `{"type": "task_running", "task_id": "...", "task": {...}}`
  * **Completed**: `{"type": "task_completed", "task_id": "...", "task": {...}}`
