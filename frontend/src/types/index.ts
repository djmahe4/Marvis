// frontend/src/types/index.ts
// Shared TypeScript types, moved out of App.tsx during the Phase 7 frontend
// restructure. ReasoningConfig / ResearchSession / ResearchCluster /
// ClusterMember are consumed today by ResearchAggregator, ClusterBoard, and
// QuantumCircuitVisualizer. Persona / CircuitDef / GateOp / SourceList /
// IngestItem are added now per the plan's type list even though nothing
// consumes them yet (phases 9-10) -- shapes are based on the backend store
// dict shapes (marvis/agents/persona_store.py, marvis/quantum/circuit_store.py,
// marvis/knowledge/source_lists.py, marvis/knowledge/ingest_store.py).

export interface ReasoningConfig {
  branches: number;
  entanglement_strength: number;
  invert: boolean;
  reasoning_depth: number;
  gate_counts: { H: number; CNOT: number; X: number };
}

// Mirrors the full-session response shape from GET /api/v1/research/sessions/{id}.
// Exported here (next to ReasoningConfig) since both ResearchAggregator and
// ClusterBoard consume it.
export interface ClusterMember {
  item_value: string;
  item_kind: string;
  note: string | null;
}

export interface ResearchCluster {
  cluster_id: string;
  name: string;
  color: string | null;
  position: number;
  members: ClusterMember[];
}

export interface ResearchSession {
  session_id: string;
  name: string;
  reasoning_config: ReasoningConfig | null;
  custom_result: unknown | null;
  scrape_results: Record<string, unknown>;
  analyze_result: unknown | null;
  filter_domain: string | null;
  persist_flag: boolean;
  step_order: string[];
  step_results: Record<string, unknown>;
  clusters: ResearchCluster[];
  created_at: string;
  updated_at: string;
}

// --- marvis/agents/persona_store.py ---
export interface Persona {
  persona_id: string;
  name: string;
  model: string;
  system_prompt: string;
  capabilities: string[];
  requests_per_minute: number;
  requests_per_day: number;
  color: string | null;
  is_seed: boolean;
  archived: boolean;
  // null = automatic (compress only under TPM pressure); a value = always
  // compress this persona's prompts at that temperature.
  compression_temperature: number | null;
  created_at: string;
  updated_at: string;
}

export interface PersonaBelief {
  persona_id: string;
  key: string;
  value: unknown;
  confidence: number;
  source: string | null;
  updated_at: string;
}

export interface PersonaInteraction {
  seq: number;
  persona_id: string;
  kind: string;
  ref_id: string | null;
  topic: string | null;
  prompt: string | null;
  outcome: unknown | null;
  created_at: string;
}

export interface PersonaCompetence {
  persona_id: string;
  topic: string;
  score: number;
  samples: number;
  last_seen_at: string;
}

// --- marvis/quantum/circuit.py / circuit_store.py ---
// The full 16-symbol palette. H/X/CNOT(alias CX)/MEASURE/RY keep their
// original semantics; everything else is additive (see circuit.py).
export type GateName =
  | 'H' | 'X' | 'Y' | 'Z'
  | 'RX' | 'RY' | 'RZ'
  | 'S' | 'SDG' | 'T' | 'TDG'
  | 'CNOT' | 'CX' | 'CZ' | 'SWAP'
  | 'MEASURE' | 'BARRIER';

export interface GateOp {
  gate: GateName;
  qubit: number;
  column: number;
  target: number | null; // CNOT/CX/CZ/SWAP target
  param: number | null; // RX/RY/RZ angle, 0..1
  label: string | null;
}

export interface CircuitDef {
  circuit_id: string;
  name: string;
  description: string | null;
  qubit_count: number;
  gates: GateOp[];
  bindings: Record<string, string>; // qubit_index (string) -> persona_id
  attached_persona_id: string | null;
  attached_session_id: string | null;
  is_seed: boolean;
  created_at: string;
  updated_at: string;
}

// --- marvis/knowledge/source_lists.py ---
export interface SourceListEntry {
  list_id: string;
  url: string;
  note: string | null;
  position: number;
  enabled: boolean;
}

export interface SourceList {
  list_id: string;
  label: string;
  description: string | null;
  is_seed: boolean;
  position: number;
  created_at: string;
  updated_at: string;
  urls: string[];
  entries?: SourceListEntry[];
}

// --- marvis/knowledge/ingest_store.py ---
export type IngestKind = 'text' | 'image' | 'url' | 'source_list';

export interface IngestItem {
  ingest_id: string;
  kind: IngestKind;
  title: string | null;
  body: string | null;
  url: string | null;
  file_path: string | null;
  mime_type: string | null;
  byte_size: number | null;
  session_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}
