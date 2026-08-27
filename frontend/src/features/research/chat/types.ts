// frontend/src/features/research/chat/types.ts
// Domain types for the chat-first research workspace.

export interface Citation {
  uri: string;
  title: string;
  domain: string;
}

export interface ChatTurnMeta {
  dork_queries?: string[];
  executed_queries?: string[];
  citations?: Citation[];
  usage?: { prompt: number; candidates: number; total: number };
  model?: string;
  temperature?: number;
  compression?: { count: number; avg_ratio: number; last_ratio: number };
  context_transparency?: any[];
  reader_job_id?: string;
  question?: any;
  review_deck?: any[];
  priorities?: any[];
  grounding_technique?: string;
  bloch_theta?: number;
  bloch_phi?: number;
  quantum_bloch?: boolean;
  dfir_nodes?: any[];
  dfir_graph?: boolean;
  sandbox_code?: string;
  sandbox_lang?: string;
}

export interface ChatTurn {
  turn_id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  meta: ChatTurnMeta | null;
  created_at: string;
}

export interface DorkSearchResult {
  answer: string;
  dork_queries: string[];
  executed_queries: string[];
  citations: Citation[];
  usage: { prompt: number; candidates: number; total: number };
  model: string;
  temperature: number;
  compression?: { count: number; avg_ratio: number; last_ratio: number };
}

export interface ResearchIndexEntry {
  list_id: string | null;
  name: string;
  entries: { url: string }[];
  is_seed: boolean;
}

export interface ResearchIndex {
  default_lists: ResearchIndexEntry[];
  user_lists: unknown[];
  domain_counts: Record<string, number>;
  total_sources: number;
}
