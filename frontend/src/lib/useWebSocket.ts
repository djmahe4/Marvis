// frontend/src/lib/useWebSocket.ts
// Small reusable WebSocket hook. AgentOrchestratorVisualizer currently opens
// its own inline WebSocket to wsBase() + '/ws/agents'; this hook is added as
// shared scaffolding for later phases (per-column circuit-run events etc.)
// but AgentOrchestratorVisualizer itself is ported unmodified this phase, so
// it is not switched over yet.
import { useEffect, useRef, useState } from 'react';

export function useWebSocket(url: string | null, onMessage: (data: unknown) => void) {
  const [connected, setConnected] = useState(false);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!url) return;
    const ws = new WebSocket(url);
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setConnected(false);
    ws.onmessage = (event) => {
      try {
        onMessageRef.current(JSON.parse(event.data));
      } catch {
        onMessageRef.current(event.data);
      }
    };
    return () => {
      ws.close();
    };
  }, [url]);

  return { connected };
}
