// frontend/src/features/knowledge/hooks.ts
// react-query hooks for the wiki/CVE/timeline routes in marvis/api/routers/wiki.py
// and marvis/api/routers/cve.py. These backend routes have existed since the
// original main.py but had no working frontend consumer until this phase.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../lib/api';

export interface WikiArticle {
  title: string;
  content: string;
  entangled_links?: string[];
  score?: number;
  [key: string]: unknown;
}

export interface TimelineSnapshot {
  state_id: string;
  data: Record<string, unknown>;
}

const knowledgeKeys = {
  wiki: (query: string) => ['wiki', query] as const,
  timeline: ['timeline'] as const,
  cve: (cveId: string) => ['cve', cveId] as const,
};

export function useWikiSearch(query: string, enabled: boolean) {
  return useQuery({
    queryKey: knowledgeKeys.wiki(query),
    queryFn: () => request<WikiArticle[]>(`/api/v1/wiki${query ? `?query=${encodeURIComponent(query)}` : ''}`),
    enabled,
  });
}

export function useCreateWikiArticle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { title: string; content: string; links?: string[] }) =>
      request<WikiArticle>('/api/v1/wiki', { method: 'POST', body: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wiki'] });
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.timeline });
    },
  });
}

export function useTimeline() {
  return useQuery({
    queryKey: knowledgeKeys.timeline,
    queryFn: () => request<TimelineSnapshot[]>('/api/v1/timeline'),
  });
}

export function useRewindTimeline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (stateId: string) =>
      request<Record<string, unknown>>('/api/v1/timeline/rewind', { method: 'POST', body: { state_id: stateId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wiki'] });
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.timeline });
    },
  });
}

export function useLookupCve(cveId: string) {
  return useQuery({
    queryKey: knowledgeKeys.cve(cveId),
    queryFn: () => request<Record<string, unknown>>(`/api/v1/cve/${encodeURIComponent(cveId)}`),
    enabled: false,
    retry: false,
  });
}
