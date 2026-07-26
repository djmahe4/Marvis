// frontend/src/shell/WorkspaceContext.tsx
// The only client-global state per the plan: active session id + active
// circuit id, via a small React context (no state library).
//
// Deviation note: this phase also carries `reasoningConfig` here. Before the
// router existed, App.tsx held a `reasoningConfig` useState that flowed
// two-way between QuantumCircuitVisualizer ("Apply as Reasoning Config") and
// ResearchAggregator (seeds `/api/v1/research/analyze` and is restored when a
// session loads). Circuits aren't persisted with an id yet (that lands in a
// later phase alongside `/api/v1/circuits`), so there is no `activeCircuitId`
// to hang that hand-off on today. To keep this port a zero-behavior-change
// move (per the GATE), `reasoningConfig` stays in this same shell context
// rather than reintroducing prop-drilling from a router root. `activeCircuitId`
// is included now, unused, as the seam later phases will attach persisted
// circuits to.
import React, { createContext, useContext, useState, useCallback } from 'react';
import type { ReasoningConfig } from '../types';

const ACTIVE_SESSION_STORAGE_KEY = 'marvis.activeResearchSessionId';

interface WorkspaceContextValue {
  activeSessionId: string | null;
  setActiveSessionId: (sessionId: string | null) => void;
  activeCircuitId: string | null;
  setActiveCircuitId: (circuitId: string | null) => void;
  reasoningConfig: ReasoningConfig | null;
  setReasoningConfig: (config: ReasoningConfig | null) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeSessionId, setActiveSessionIdState] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [activeCircuitId, setActiveCircuitId] = useState<string | null>(null);
  const [reasoningConfig, setReasoningConfig] = useState<ReasoningConfig | null>(null);

  const setActiveSessionId = useCallback((sessionId: string | null) => {
    setActiveSessionIdState(sessionId);
    try {
      if (sessionId) {
        window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
      } else {
        window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      }
    } catch {
      /* localStorage unavailable (e.g. private browsing) -- session id is still tracked in state */
    }
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        activeSessionId,
        setActiveSessionId,
        activeCircuitId,
        setActiveCircuitId,
        reasoningConfig,
        setReasoningConfig,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within a WorkspaceProvider');
  return ctx;
}
