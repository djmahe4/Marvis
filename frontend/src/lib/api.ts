// frontend/src/lib/api.ts
// Shared API/WebSocket base helpers -- consolidates what was previously
// duplicated apiBase() implementations across WikiSearch, ResearchAggregator,
// and QuantumCircuitVisualizer, plus the inline WS URL construction in
// AgentOrchestratorVisualizer. Reads the backend port from
// VITE_API_PORT (falling back to 8000) so a configurable backend port
// doesn't silently break the frontend if it's ever changed via dev.py.

const backendPort = (): string => {
  const fromEnv = import.meta.env.VITE_API_PORT;
  return fromEnv && String(fromEnv).trim() ? String(fromEnv) : '8000';
};

export const apiBase = (): string => {
  const host = window.location.hostname ? `${window.location.hostname}:${backendPort()}` : `localhost:${backendPort()}`;
  return `${window.location.protocol}//${host}`;
};

export const wsBase = (): string => {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.hostname ? `${window.location.hostname}:${backendPort()}` : `localhost:${backendPort()}`;
  return `${wsProtocol}//${host}`;
};

// Shared JSON fetch primitive for react-query hooks (Phase 8+). Callers pass
// a path relative to apiBase() plus standard RequestInit -- JSON bodies are
// stringified automatically when `body` is a plain object/array rather than
// an already-serialized string. Throws on non-2xx so react-query's
// isError/onError flows work without every hook re-checking response.ok.
export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function request<T>(path: string, init?: RequestOptions): Promise<T> {
  const { body, headers, ...rest } = init ?? {};
  const isPlainBody = body !== undefined && typeof body !== 'string';
  const response = await fetch(`${apiBase()}${path}`, {
    ...rest,
    headers: isPlainBody ? { 'Content-Type': 'application/json', ...(headers ?? {}) } : headers,
    body: isPlainBody ? JSON.stringify(body) : (body as BodyInit | undefined),
  });
  if (!response.ok) {
    throw new Error(`${rest.method ?? 'GET'} ${path} failed: ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
