// frontend/src/features/agents/hooks.ts
// react-query hook for a single orchestrated task (marvis/api/routers/tasks.py
// GET /api/v1/tasks/{task_id}). Polls while the task is still queued/running
// so callers (e.g. CircuitStudio's run panel) can show the actual persona
// output as soon as it lands, instead of only ever showing "RUNNING" with no
// way to see the result.
import { useQuery } from '@tanstack/react-query';
import { request } from '../../lib/api';
import { queryKeys } from '../../lib/queryKeys';

export interface OrchestratedTask {
  task_id: string;
  capability: string;
  payload: { prompt?: string; parts?: unknown };
  status: 'queued' | 'running' | 'completed' | 'interrupted';
  assigned_agent: string | null;
  result: { response?: string; error?: string } | null;
}

export function useTask(taskId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.tasks.detail(taskId ?? ''),
    queryFn: () => request<OrchestratedTask>(`/api/v1/tasks/${taskId}`),
    enabled: !!taskId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'queued' || status === 'running' ? 1500 : false;
    },
  });
}
