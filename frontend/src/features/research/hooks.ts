// frontend/src/features/research/hooks.ts
// react-query hooks wrapping the research feature's backend endpoints,
// replacing the raw fetch() calls that used to live inline in
// ResearchAggregator.tsx. All hooks use lib/api.ts's `request<T>` as the
// single fetch primitive.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../lib/api';
import { queryKeys } from '../../lib/queryKeys';
import type { ReasoningConfig, ResearchSession } from '../../types';
import type { AggregateResult, AnalyzeResult, ScrapeResult, SessionSummary, SourceRecord } from './types';

// --- Sessions ---------------------------------------------------------

export function useSessions() {
  return useQuery({
    queryKey: queryKeys.sessions.all,
    queryFn: () => request<SessionSummary[]>('/api/v1/research/sessions'),
  });
}

export function useCreateSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { name: string; reasoningConfig: ReasoningConfig | null }) =>
      request<ResearchSession>('/api/v1/research/sessions', {
        method: 'POST',
        body: { name: vars.name, reasoning_config: vars.reasoningConfig },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
    },
  });
}

export function useLoadSession() {
  return useMutation({
    mutationFn: (sessionId: string) => request<ResearchSession>(`/api/v1/research/sessions/${sessionId}`),
  });
}

export function useDeleteSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) =>
      request<void>(`/api/v1/research/sessions/${sessionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
    },
  });
}

export interface UpdateSessionPayload {
  custom_result: unknown;
  scrape_results: Record<string, unknown>;
  analyze_result: unknown;
  reasoning_config: ReasoningConfig | null;
  filter_domain: string;
  persist_flag: boolean;
}

export function useUpdateSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { sessionId: string; payload: UpdateSessionPayload }) =>
      request<ResearchSession>(`/api/v1/research/sessions/${vars.sessionId}`, {
        method: 'PUT',
        body: vars.payload,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
    },
  });
}

// --- Default (curated) sources -----------------------------------------

export function useDefaultSources() {
  return useQuery({
    queryKey: queryKeys.research.defaultSources,
    queryFn: () => request<Record<string, string[]>>('/api/v1/research/default-sources'),
    enabled: false, // loaded on demand via refetch(), matching the original "Load Curated Sources" button
    staleTime: Infinity,
  });
}

// --- Aggregate (custom + curated-step, same endpoint) -------------------

export interface AggregateBody {
  list_urls?: string[];
  filter_domain?: string | null;
  persist?: boolean;
  use_default?: boolean;
  source_label?: string;
  session_id?: string | null;
}

export function useAggregate() {
  return useMutation({
    mutationFn: (body: AggregateBody) =>
      request<AggregateResult>('/api/v1/research/aggregate', { method: 'POST', body }),
  });
}

// --- Scrape ---------------------------------------------------------

export function useScrapeSite() {
  return useMutation({
    mutationFn: (vars: { homepageUrl: string; postLimit: number; persist: boolean }) =>
      request<ScrapeResult>('/api/v1/research/scrape', {
        method: 'POST',
        body: { homepage_url: vars.homepageUrl, post_limit: vars.postLimit, persist: vars.persist },
      }),
  });
}

// --- Analyze ---------------------------------------------------------

export function useAnalyze() {
  return useMutation({
    mutationFn: (vars: { urls: string[]; topic: string | null; reasoningConfig: ReasoningConfig | null }) =>
      request<AnalyzeResult>('/api/v1/research/analyze', {
        method: 'POST',
        body: { urls: vars.urls, topic: vars.topic, reasoning_config: vars.reasoningConfig },
      }),
  });
}

// --- Saved source search -------------------------------------------------

export function useSearchSources() {
  return useMutation({
    mutationFn: (query: string) =>
      request<SourceRecord[]>(`/api/v1/research/sources?query=${encodeURIComponent(query)}`),
  });
}

// --- Wiki -----------------------------------------------------------------

export interface WikiArticle {
  id: string;
  title: string;
  content: string;
  links: string[];
  score?: number;
}

export function useWikiArticles() {
  return useQuery({
    queryKey: ['wiki-articles'],
    queryFn: () => request<WikiArticle[]>('/api/v1/wiki'),
  });
}

export function useWikiSearch() {
  return useMutation({
    mutationFn: (query: string) =>
      request<WikiArticle[]>(`/api/v1/wiki?query=${encodeURIComponent(query)}`),
  });
}

export function useCreateWikiArticle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; content: string; links: string[] }) =>
      request<WikiArticle>('/api/v1/wiki', {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wiki-articles'] });
    },
  });
}

