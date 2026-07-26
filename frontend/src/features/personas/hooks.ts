// frontend/src/features/personas/hooks.ts
// react-query hooks for the persona CRUD/fork/beliefs/interactions/competence
// routes added in marvis/api/routers/personas.py.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../lib/api';
import { queryKeys } from '../../lib/queryKeys';
import type { Persona, PersonaBelief, PersonaCompetence, PersonaInteraction } from '../../types';

export function usePersonas() {
  return useQuery({
    queryKey: queryKeys.personas.all,
    queryFn: () => request<Persona[]>('/api/v1/personas'),
  });
}

export function usePersona(personaId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.personas.detail(personaId ?? ''),
    queryFn: () => request<Persona>(`/api/v1/personas/${personaId}`),
    enabled: !!personaId,
  });
}

export interface CreatePersonaPayload {
  name: string;
  model: string;
  system_prompt?: string;
  capabilities?: string[];
  requests_per_minute?: number;
  requests_per_day?: number;
  color?: string | null;
  compression_temperature?: number | null;
}

export function useCreatePersona() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePersonaPayload) =>
      request<Persona>('/api/v1/personas', { method: 'POST', body: payload }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.personas.all }),
  });
}

export function useUpdatePersona() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { personaId: string; payload: Partial<CreatePersonaPayload & { archived: boolean }> }) =>
      request<Persona>(`/api/v1/personas/${vars.personaId}`, { method: 'PATCH', body: vars.payload }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.personas.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.personas.detail(vars.personaId) });
    },
  });
}

export function useDeletePersona() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personaId: string) => request<void>(`/api/v1/personas/${personaId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.personas.all }),
  });
}

export function useForkPersona() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { personaId: string; newName: string }) =>
      request<Persona>(`/api/v1/personas/${vars.personaId}/fork`, {
        method: 'POST',
        body: { new_name: vars.newName },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.personas.all }),
  });
}

export function usePersonaInteractions(personaId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.personas.interactions(personaId ?? ''),
    queryFn: () => request<PersonaInteraction[]>(`/api/v1/personas/${personaId}/interactions`),
    enabled: !!personaId,
  });
}

export function usePersonaBeliefs(personaId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.personas.beliefs(personaId ?? ''),
    queryFn: () => request<Record<string, PersonaBelief>>(`/api/v1/personas/${personaId}/beliefs`),
    enabled: !!personaId,
  });
}

export function usePersonaCompetence(personaId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.personas.competence(personaId ?? ''),
    queryFn: () => request<PersonaCompetence[]>(`/api/v1/personas/${personaId}/competence`),
    enabled: !!personaId,
  });
}
