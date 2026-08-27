// frontend/src/features/circuits/hooks.ts
// react-query hooks for the persisted-circuit CRUD/attach/compile/run routes
// added in marvis/api/routers/circuits.py, plus the pre-existing stateless
// compile-v2 endpoint.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '../../lib/api';
import { queryKeys } from '../../lib/queryKeys';
import type { CircuitDef, GateOp } from '../../types';

export interface CompiledCircuit {
  qubit_count: number;
  columns: number;
  lanes: Array<{
    qubit: number;
    persona_id: string | null;
    persona_name: string | null;
    fallback_angle: string | null;
    branch_factor: number;
    stance: string;
    reframe: boolean;
    polarity: number;
    breadth: number;
    intensity: number;
    confidence_bias: number;
    phase_offset: number;
    depth: number;
    entangled_with: number[];
  }>;
  entanglement_pairs: Array<{ control: number; target: number; column: number; symmetric: boolean }>;
  measurement_columns: number[];
  requires_hitl: boolean;
  ry_gates: Array<{ qubit: number; column: number; param: number }>;
  rx_gates: Array<{ qubit: number; column: number; param: number }>;
  rz_gates: Array<{ qubit: number; column: number; param: number }>;
  phase_gates: Array<{ qubit: number; column: number; delta: number }>;
  swap_columns: Array<{ a: number; b: number; column: number }>;
  barrier_columns: number[];
  mermaid: string;
  branches: number;
  entanglement_strength: number;
  invert: boolean;
  reasoning_depth: number;
  gate_counts: Record<string, number>;
}

export function useCircuits() {
  return useQuery({
    queryKey: queryKeys.circuits.all,
    queryFn: () => request<CircuitDef[]>('/api/v1/circuits'),
  });
}

export function useCircuit(circuitId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.circuits.detail(circuitId ?? ''),
    queryFn: () => request<CircuitDef>(`/api/v1/circuits/${circuitId}`),
    enabled: !!circuitId,
  });
}

export interface CircuitPayload {
  name: string;
  description?: string | null;
  qubit_count: number;
  gates: GateOp[];
  bindings: Record<string, string>;
}

export function useCreateCircuit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CircuitPayload) =>
      request<CircuitDef>('/api/v1/circuits', { method: 'POST', body: payload }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.circuits.all }),
  });
}

export function useUpdateCircuit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { circuitId: string; payload: Partial<CircuitPayload> }) =>
      request<CircuitDef>(`/api/v1/circuits/${vars.circuitId}`, { method: 'PUT', body: vars.payload }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.circuits.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.circuits.detail(vars.circuitId) });
    },
  });
}

export function useDeleteCircuit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (circuitId: string) => request<void>(`/api/v1/circuits/${circuitId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.circuits.all }),
  });
}

export function useAttachCircuit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { circuitId: string; personaId?: string | null; sessionId?: string | null }) =>
      request<CircuitDef>(`/api/v1/circuits/${vars.circuitId}/attach`, {
        method: 'POST',
        body: { persona_id: vars.personaId ?? null, session_id: vars.sessionId ?? null },
      }),
    onSuccess: (_data, vars) => queryClient.invalidateQueries({ queryKey: queryKeys.circuits.detail(vars.circuitId) }),
  });
}

export function useCompileCircuitV2() {
  return useMutation({
    mutationFn: (vars: { qubitCount: number; gates: GateOp[]; bindings: Record<string, string> }) =>
      request<CompiledCircuit>('/api/v1/circuit/compile-v2', {
        method: 'POST',
        body: { qubit_count: vars.qubitCount, gates: vars.gates, bindings: vars.bindings },
      }),
  });
}

export function useCompilePersistedCircuit() {
  return useMutation({
    mutationFn: (circuitId: string) =>
      request<CompiledCircuit>(`/api/v1/circuits/${circuitId}/compile`, { method: 'POST' }),
  });
}

export interface RunCircuitBranch {
  branch_id: string;
  hypothesis: string;
  confidence: number;
  evidence: string[];
  persona_id: string | null;
  stance: string;
  polarity: number;
}

export interface RunCircuitResult {
  session_id: string;
  branches: RunCircuitBranch[];
  task_ids: string[];
  requires_hitl: boolean;
  halted_at_column: number | null;
}

export function useRunCircuit() {
  return useMutation({
    mutationFn: (vars: { circuitId: string; prompt: string; urls: string[] }) =>
      request<RunCircuitResult>(`/api/v1/circuits/${vars.circuitId}/run`, {
        method: 'POST',
        body: { prompt: vars.prompt, urls: vars.urls },
      }),
  });
}

export function useMeasure() {
  return useMutation({
    mutationFn: (vars: {
      sessionId: string;
      selectedBranchId: string;
      reviewer: string;
      rationale: string;
    }) =>
      request<{ branch: RunCircuitBranch }>(`/api/v1/reasoning/${vars.sessionId}/measure`, {
        method: 'POST',
        body: {
          selected_branch_id: vars.selectedBranchId,
          reviewer: vars.reviewer,
          rationale: vars.rationale,
        },
      }),
  });
}

