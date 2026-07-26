// frontend/src/features/sources/hooks.ts
// react-query hooks for marvis/api/routers/source_lists.py.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../lib/api';
import { queryKeys } from '../../lib/queryKeys';
import type { SourceList } from '../../types';

export function useSourceLists() {
  return useQuery({
    queryKey: queryKeys.sourceLists.all,
    queryFn: () => request<SourceList[]>('/api/v1/source-lists'),
  });
}

export function useSourceList(listId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.sourceLists.detail(listId ?? ''),
    queryFn: () => request<SourceList>(`/api/v1/source-lists/${listId}`),
    enabled: !!listId,
  });
}

export function useCreateSourceList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { label: string; description?: string | null }) =>
      request<SourceList>('/api/v1/source-lists', { method: 'POST', body: vars }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sourceLists.all }),
  });
}

export function useUpdateSourceList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { listId: string; payload: { label?: string; description?: string | null } }) =>
      request<SourceList>(`/api/v1/source-lists/${vars.listId}`, { method: 'PATCH', body: vars.payload }),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sourceLists.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.sourceLists.detail(vars.listId) });
    },
  });
}

export function useDeleteSourceList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (listId: string) => request<void>(`/api/v1/source-lists/${listId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sourceLists.all }),
  });
}

export function useForkSourceList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { listId: string; newLabel: string }) =>
      request<SourceList>(`/api/v1/source-lists/${vars.listId}/fork`, {
        method: 'POST',
        body: { new_label: vars.newLabel },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sourceLists.all }),
  });
}

export function useAddSourceListEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { listId: string; url: string; note?: string | null }) =>
      request<SourceList>(`/api/v1/source-lists/${vars.listId}/entries`, {
        method: 'POST',
        body: { url: vars.url, note: vars.note ?? null },
      }),
    onSuccess: (_d, vars) => queryClient.invalidateQueries({ queryKey: queryKeys.sourceLists.detail(vars.listId) }),
  });
}

export function useRemoveSourceListEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { listId: string; url: string }) =>
      request<SourceList>(`/api/v1/source-lists/${vars.listId}/entries`, {
        method: 'DELETE',
        body: { url: vars.url },
      }),
    onSuccess: (_d, vars) => queryClient.invalidateQueries({ queryKey: queryKeys.sourceLists.detail(vars.listId) }),
  });
}
