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
