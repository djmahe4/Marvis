// frontend/src/features/ingest/hooks.ts
// react-query hooks for marvis/api/routers/ingest.py (multipart create,
// list/detail/delete, dispatch).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiBase, request } from '../../lib/api';
import { queryKeys } from '../../lib/queryKeys';
import type { IngestItem, IngestKind } from '../../types';

export function useIngestItems(kind?: IngestKind) {
  return useQuery({
    queryKey: kind ? [...queryKeys.ingest.all, kind] : queryKeys.ingest.all,
    queryFn: () => request<IngestItem[]>(`/api/v1/ingest${kind ? `?kind=${kind}` : ''}`),
  });
}

export interface CreateIngestPayload {
  kind: IngestKind;
  text?: string;
  url?: string;
  title?: string;
  session_id?: string;
  file?: File;
}

export function useCreateIngestItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateIngestPayload) => {
      const form = new FormData();
      form.append('kind', payload.kind);
      if (payload.text) form.append('text', payload.text);
      if (payload.url) form.append('url', payload.url);
      if (payload.title) form.append('title', payload.title);
      if (payload.session_id) form.append('session_id', payload.session_id);
      if (payload.file) form.append('file', payload.file);
      const response = await fetch(`${apiBase()}/api/v1/ingest`, { method: 'POST', body: form });
      if (!response.ok) throw new Error(`ingest failed: ${response.status}`);
      return (await response.json()) as IngestItem;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.ingest.all }),
  });
}

export function useDeleteIngestItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ingestId: string) => request<void>(`/api/v1/ingest/${ingestId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.ingest.all }),
  });
}

export function useDispatchIngestItem() {
  return useMutation({
    mutationFn: (vars: { ingestId: string; action: 'analyze' | 'add_to_list' | 'seed_circuit'; listId?: string; topic?: string }) =>
      request<Record<string, unknown>>(`/api/v1/ingest/${vars.ingestId}/dispatch`, {
        method: 'POST',
        body: { action: vars.action, list_id: vars.listId, topic: vars.topic },
      }),
  });
}
