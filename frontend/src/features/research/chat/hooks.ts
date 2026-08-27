// frontend/src/features/research/chat/hooks.ts
// react-query hooks for the chat-first research workspace: multi-turn chat,
// the standalone one-shot dork+ground search, saving into the Wiki Vault,
// and the browsable GitHub-lists/sources index.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../../lib/api';
import { queryKeys } from '../../../lib/queryKeys';
import type { ReasoningConfig } from '../../../types';
import type { WikiDocument } from '../../wiki/hooks';
import type { ChatTurn, DorkSearchResult, ResearchIndex } from './types';

export function useChatTurns(sessionId: string | null) {
  return useQuery({
    queryKey: queryKeys.research.chat(sessionId ?? ''),
    queryFn: () => request<ChatTurn[]>(`/api/v1/research/sessions/${sessionId}/chat`),
    enabled: Boolean(sessionId),
  });
}

export function useSendChatMessage(sessionId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { message: string; useSearch: boolean; reasoningConfig?: ReasoningConfig | null }) =>
      request<ChatTurn>(`/api/v1/research/sessions/${sessionId}/chat`, {
        method: 'POST',
        body: { message: vars.message, use_search: vars.useSearch, reasoning_config: vars.reasoningConfig ?? null },
      }),
    onSuccess: () => {
      if (sessionId) queryClient.invalidateQueries({ queryKey: queryKeys.research.chat(sessionId) });
    },
  });
}

export function useRunDork() {
  return useMutation({
    mutationFn: (vars: { topic: string; sources?: string[]; count?: number }) =>
      request<DorkSearchResult>('/api/v1/research/dork', {
        method: 'POST',
        body: { topic: vars.topic, sources: vars.sources ?? [], count: vars.count ?? 5 },
      }),
  });
}

export function useSaveResearchEntry(sessionId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { title: string; folder: string; tags: string[]; content?: string; turnIds?: string[] }) =>
      request<WikiDocument>(`/api/v1/research/sessions/${sessionId}/save-entry`, {
        method: 'POST',
        body: {
          title: vars.title,
          folder: vars.folder,
          tags: vars.tags,
          content: vars.content ?? null,
          turn_ids: vars.turnIds ?? [],
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.wiki.vault });
      queryClient.invalidateQueries({ queryKey: queryKeys.wiki.tags });
    },
  });
}

export function useResearchIndex() {
  return useQuery({
    queryKey: queryKeys.research.index,
    queryFn: () => request<ResearchIndex>('/api/v1/research/index'),
  });
}

export function useWikiVaultTags() {
  return useQuery({
    queryKey: queryKeys.wiki.tags,
    queryFn: () => request<string[]>('/api/v1/wiki/vault/tags'),
  });
}
