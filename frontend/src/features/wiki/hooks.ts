import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { request } from '../../lib/api';

export interface WikiDocument {
  id: string;
  folder: string;
  title: string;
  content: string;
  body: string;
  frontmatter: Record<string, any>;
  headings: string[];
  wikilinks: string[];
  updated_at?: string;
}

export interface MentionItem {
  type: 'folder' | 'document' | 'heading';
  label: string;
  value: string;
}

export interface WikiVaultData {
  documents: WikiDocument[];
  folders: string[];
}

export function useWikiVault() {
  return useQuery({
    queryKey: ['wiki-vault'],
    queryFn: () => request<WikiVaultData>('/api/v1/wiki/vault'),
  });
}

export function useSaveWikiDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { folder: string; title: string; content: string }) =>
      request<WikiDocument>('/api/v1/wiki/vault/save', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wiki-vault'] });
    },
  });
}

export function useWikiMentions(query: string) {
  return useQuery({
    queryKey: ['wiki-mentions', query],
    queryFn: () => request<MentionItem[]>(`/api/v1/wiki/mentions?q=${encodeURIComponent(query)}`),
    enabled: Boolean(query),
  });
}
