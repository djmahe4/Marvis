// frontend/src/features/research/types.ts
// Domain types for the research feature, factored out of ResearchAggregator
// during the Phase 8 panel decomposition so hooks.ts and the panel
// components can share them without importing from the orchestrator.

export interface FeedEntry {
  title: string;
  link: string;
  published: string;
  source_feed: string;
}

export interface AggregateResult {
  total: number;
  unique: number;
  groups: Record<string, string[]>;
  per_list: Record<string, { fetched: boolean; found: number }>;
  feed_entries: Record<string, FeedEntry[]>;
  correlated_domains: Record<string, string[]>;
}

export interface ScrapedPost {
  title: string;
  link: string;
  text: string;
}

export interface ScrapeResult {
  homepage: string;
  posts: ScrapedPost[];
}

export interface SourceRecord {
  url: string;
  domain: string;
  source_list: string;
  keywords: string[];
  created_at: string;
}

export interface AnalyzeBranch {
  branch_id: string;
  hypothesis: string;
  confidence: number;
  evidence: string[];
}

export interface AnalyzeResult {
  session_id?: string;
  task_id: string;
  branches: AnalyzeBranch[];
}

export interface SessionSummary {
  session_id: string;
  name: string;
  step_count: number;
  cluster_count: number;
  created_at: string;
  updated_at: string;
}
