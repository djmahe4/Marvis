// frontend/src/features/live/QuantumTimeline.tsx
// Vertical, live-updating circuit execution timeline.
// Each WS event becomes one step node: superposition (H), entanglement (CNOT),
// barrier (BARRIER), or measurement (MEASURE). Branch cards scroll horizontally
// at the latest event to show current confidence state.
import React from 'react';
import { Zap, GitBranch, Pause, Layers, Circle } from 'lucide-react';
import type { BranchSnapshot } from './hooks';

export interface TimelineEvent {
  type: string;
  column: number;
  ts: string;
}

interface QuantumTimelineProps {
  events: TimelineEvent[];
  branches: BranchSnapshot[];
  halted: boolean;
  activeStep?: number;
}

const EVENT_META: Record<string, { icon: React.ElementType; label: string; color: string; border: string }> = {
  circuit_superposition:  { icon: Zap,       label: 'Superposition',              color: 'text-purple-400', border: 'border-purple-500/40' },
  circuit_entanglement:   { icon: GitBranch,  label: 'Entanglement',               color: 'text-teal-400',   border: 'border-teal-500/40'   },
  circuit_barrier:        { icon: Layers,     label: 'Barrier',                    color: 'text-amber-400',  border: 'border-amber-500/40'  },
  circuit_measurement:    { icon: Pause,      label: 'MEASURE — halted',           color: 'text-red-400',    border: 'border-red-500/60'    },
  measurement_collapsed:  { icon: Circle,     label: 'Measurement collapsed',      color: 'text-green-400',  border: 'border-green-500/40'  },
  task_submitted:         { icon: Circle,     label: 'Task submitted',             color: 'text-blue-400',   border: 'border-blue-500/30'   },
  task_completed:         { icon: Circle,     label: 'Task completed',             color: 'text-green-400',  border: 'border-green-500/30'  },
  superposition:          { icon: Zap,        label: 'Superposition (research)',   color: 'text-purple-400', border: 'border-purple-500/40' },
  entanglement:           { icon: GitBranch,  label: 'Entanglement (research)',    color: 'text-teal-400',   border: 'border-teal-500/40'   },
  measurement:            { icon: Circle,     label: 'Measurement collapsed',      color: 'text-green-400',  border: 'border-green-500/40'  },
};

export const QuantumTimeline: React.FC<QuantumTimelineProps> = ({ events, branches, halted, activeStep: _activeStep }) => {
  const [expandedBranchId, setExpandedBranchId] = React.useState<string | null>(null);

  if (events.length === 0) {
    return (
      <div className="glass-panel p-8 rounded-xl border border-white/10 flex flex-col items-center gap-3 text-gray-500 min-h-40">
        <div className="w-8 h-8 rounded-full border-2 border-gray-700 border-t-purple-500 animate-spin" />
        <p className="text-sm">Waiting for execution events…</p>
        <p className="text-xs">Circuit events will appear here live via WebSocket.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {events.map((ev, i) => {
        const meta = EVENT_META[ev.type] ?? { icon: Circle, label: ev.type, color: 'text-gray-400', border: 'border-white/10' };
        const Icon = meta.icon as any;
        const isLast = i === events.length - 1;

        return (
          <div key={i} className="flex gap-4">
            {/* Spine */}
            <div className="flex flex-col items-center">
              <div className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${meta.border} bg-black/40`}>
                <Icon className={`w-4 h-4 ${meta.color}`} />
              </div>
              {!isLast && <div className="w-px flex-1 bg-white/10 mt-1" />}
            </div>

            {/* Content card */}
            <div className={`flex-1 glass-panel p-4 rounded-xl border mb-2 ${meta.border}`}>
              <div className="flex items-center justify-between">
                <span className={`text-sm font-semibold ${meta.color}`}>{meta.label}</span>
                <div className="flex items-center gap-3">
                  {ev.column >= 0 && (
                    <span className="text-[10px] font-mono text-gray-500">col {ev.column}</span>
                  )}
                  <span className="text-[10px] text-gray-600">{ev.ts}</span>
                  {halted && isLast && (
                    <span className="text-[10px] text-amber-400 animate-pulse font-semibold">HALTED</span>
                  )}
                </div>
              </div>

              {/* Branch cards on most recent event */}
              {isLast && branches.length > 0 && (
                <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
                  {branches.map((b: BranchSnapshot) => {
                    const isExpanded = expandedBranchId === b.branch_id;
                    return (
                      <div
                        key={b.branch_id}
                        onClick={() => setExpandedBranchId(isExpanded ? null : b.branch_id)}
                        className={`shrink-0 cursor-pointer transition-all duration-200 rounded-lg p-3 border ${
                          isExpanded
                            ? 'w-96 bg-purple-950/40 border-purple-500/60 shadow-lg shadow-purple-950/50'
                            : 'w-64 bg-black/40 hover:bg-black/60 border-white/10 hover:border-purple-500/30'
                        } space-y-2`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-purple-300 font-semibold">{b.branch_id}</span>
                            <span className="text-[10px] text-gray-500">{b.stance}</span>
                          </div>
                          <span
                            className={`text-xs font-mono px-2 py-0.5 rounded font-bold ${
                              b.confidence >= 0.7
                                ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                                : b.confidence >= 0.4
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }`}
                          >
                            {(b.confidence * 100).toFixed(0)}%
                          </span>
                        </div>
                        <p className={`text-xs text-gray-200 leading-relaxed ${isExpanded ? 'whitespace-pre-wrap' : 'line-clamp-3'}`}>
                          {b.hypothesis}
                        </p>
                        {b.evidence && b.evidence.length > 0 && (
                          <div className="pt-1 border-t border-white/5 flex flex-wrap gap-1">
                            {b.evidence.map((evidenceItem: string, idx: number) => (
                              <span key={idx} className="text-[10px] bg-black/40 text-gray-400 px-1.5 py-0.5 rounded border border-white/5">
                                {evidenceItem}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="text-[10px] text-purple-400/70 font-mono text-right pt-1">
                          {isExpanded ? '▲ Click to collapse' : '▼ Click to expand'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default QuantumTimeline;
