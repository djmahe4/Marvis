// frontend/src/features/live/hooks.ts
// Polls GET /api/v1/reasoning/{sessionId} for branch snapshots.
import { useQuery, useMutation } from '@tanstack/react-query';
import { request } from '../../lib/api';

export interface BranchSnapshot {
  branch_id: string;
  hypothesis: string;
  confidence: number;
  stance: string;
  evidence: string[];
  persona_id: string | null;
  polarity: number;
}

export interface ReasoningSessionSnapshot {
  session_id: string;
  step: number;
  branches: BranchSnapshot[];
}

export function useReasoningSession(sessionId: string | undefined) {
  return useQuery({
    queryKey: ['reasoning-session', sessionId],
    queryFn: () => request<ReasoningSessionSnapshot>(`/api/v1/reasoning/${sessionId}`),
    enabled: !!sessionId,
    refetchInterval: 2000,
  });
}

export function usePauseSession() {
  return useMutation({
    mutationFn: (sessionId: string) =>
      request<{ session_id: string; status: string }>(`/api/v1/reasoning/${sessionId}/pause`, {
        method: 'POST',
      }),
  });
}

export function useResumeSession() {
  return useMutation({
    mutationFn: (sessionId: string) =>
      request<{ session_id: string; status: string }>(`/api/v1/reasoning/${sessionId}/resume`, {
        method: 'POST',
      }),
  });
}
