// frontend/src/features/live/LiveRunPage.tsx
// Universal agentic run visualization page. Mounted at /run/:sessionId.
// Subscribes to /ws/agents, renders QuantumTimeline, and shows MeasurePanel
// inline when circuit halts at a MEASURE gate.
import React, { useCallback, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Zap } from 'lucide-react';
import { wsBase } from '../../lib/api';
import { useWebSocket } from '../../lib/useWebSocket';
import { useReasoningSession, usePauseSession, useResumeSession } from './hooks';
import QuantumTimeline from './QuantumTimeline';
import MeasurePanel from '../circuits/MeasurePanel';

interface WsEvent {
  type: string;
  session_id?: string;
  column?: number;
  task_id?: string;
}

export interface TimelineEvent {
  type: string;
  column: number;
  ts: string;
}

export const LiveRunPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [requiresHitl, setRequiresHitl] = useState(false);
  const [halted, setHalted] = useState(false);

  const sessionQuery = useReasoningSession(sessionId);
  const pauseMutation = usePauseSession();
  const resumeMutation = useResumeSession();

  const handleTogglePause = () => {
    if (!sessionId) return;
    if (halted) {
      resumeMutation.mutate(sessionId, {
        onSuccess: () => setHalted(false),
        onError: (err) => console.error('Failed to resume session:', err),
      });
    } else {
      pauseMutation.mutate(sessionId, {
        onSuccess: () => setHalted(true),
        onError: (err) => console.error('Failed to pause session:', err),
      });
    }
  };

  const onMessage = useCallback(
    (raw: unknown) => {
      const ev = raw as WsEvent;
      if (ev.session_id && ev.session_id !== sessionId) return;

      setEvents((prev) => {
        const next = [
          ...prev,
          { type: ev.type, column: ev.column ?? -1, ts: new Date().toLocaleTimeString() },
        ];
        return next.length > 250 ? next.slice(-250) : next;
      });

      if (ev.type === 'circuit_measurement' || ev.type === 'measurement') {
        setRequiresHitl(true);
        setHalted(true);
      }
      if (ev.type === 'task_completed') {
        setHalted(false);
      }
    },
    [sessionId]
  );

  const { connected } = useWebSocket(sessionId ? `${wsBase()}/ws/agents` : null, onMessage);

  const handleExport = () => {
    if (!sessionQuery.data) return;
    const snap = sessionQuery.data;
    const lines: string[] = [
      `# Marvis Brain Export — Session ${snap.session_id}`,
      ``,
      `> Exported at ${new Date().toISOString()}`,
      ``,
      `## Reasoning Branches (Step ${snap.step})`,
      ``,
      ...snap.branches.map(
        (b) =>
          `### ${b.branch_id} — ${(b.confidence * 100).toFixed(0)}% (${b.stance})\n\n${b.hypothesis}\n\n**Evidence:** ${b.evidence.join(', ')}\n`
      ),
      ``,
      `## Timeline Events`,
      ``,
      ...events.map((e) => `- \`${e.ts}\` **${e.type}** col=${e.column}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `marvis-brain-${snap.session_id.slice(0, 8)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <button
          className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-1.5 text-xs font-mono ${connected ? 'text-green-400' : 'text-red-400'}`}>
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
            {connected ? 'Live' : 'Disconnected'}
          </div>
          <button
            className={`btn-glass px-3 py-1.5 text-xs flex items-center gap-1.5 border ${
              halted
                ? 'border-amber-500/50 text-amber-300 bg-amber-500/10'
                : 'border-gray-700 text-gray-300 hover:text-white'
            }`}
            onClick={handleTogglePause}
            disabled={pauseMutation.isPending || resumeMutation.isPending}
          >
            {halted ? '▶ Resume Flow' : '⏸ Pause Flow'}
          </button>
          <button
            className="btn-glass px-4 py-1.5 text-sm flex items-center gap-2 border-indigo-500/40 text-indigo-300"
            onClick={handleExport}
            disabled={!sessionQuery.data}
          >
            <Download className="w-4 h-4" />
            Export Brain
          </button>
        </div>
      </div>

      {/* Session header */}
      <div className="glass-panel p-5 rounded-xl border border-purple-500/30">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Zap className="w-6 h-6 text-purple-400" />
          Agentic Run
          <span className="text-sm font-normal text-gray-500 font-mono ml-2">
            {sessionId?.slice(0, 8)}…
          </span>
        </h1>
        <p className="text-sm text-gray-400 mt-1">
          Watch the quantum reasoning loop execute column-by-column. Pause at any MEASURE gate to review and collapse branches.
        </p>
      </div>

      {/* Live timeline */}
      <QuantumTimeline
        events={events}
        branches={sessionQuery.data?.branches ?? []}
        halted={halted}
      />

      {/* HITL panel — renders inline when execution halts */}
      {requiresHitl && sessionId && (sessionQuery.data?.branches ?? []).length > 0 && (
        <div className="glass-panel p-6 rounded-xl border border-amber-500/30">
          <h2 className="text-lg font-bold text-amber-400 mb-2">
            ⚡ Execution halted — MEASURE gate reached
          </h2>
          <p className="text-sm text-gray-400 mb-4">
            Select the reasoning branch to collapse into. You can edit its hypothesis before committing.
          </p>
          <MeasurePanel
            sessionId={sessionId}
            branches={sessionQuery.data?.branches ?? []}
            onCollapsed={() => {
              setRequiresHitl(false);
              setHalted(false);
              setEvents((prev) => [
                ...prev,
                { type: 'measurement_collapsed', column: -1, ts: new Date().toLocaleTimeString() },
              ]);
            }}
          />
        </div>
      )}
    </div>
  );
};

export default LiveRunPage;
