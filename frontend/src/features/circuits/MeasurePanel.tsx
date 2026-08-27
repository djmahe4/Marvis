// frontend/src/features/circuits/MeasurePanel.tsx
import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useMeasure } from './hooks';
import type { BranchSnapshot } from '../live/hooks';
import type { RunCircuitBranch } from './hooks';

export type MeasurableBranch = BranchSnapshot | RunCircuitBranch;

interface MeasurePanelProps {
  sessionId: string;
  branches: MeasurableBranch[];
  onCollapsed?: () => void;
}

export const MeasurePanel: React.FC<MeasurePanelProps> = ({ sessionId, branches, onCollapsed }) => {
  const [selected, setSelected] = useState(branches[0]?.branch_id ?? '');
  const [rationale, setRationale] = useState('');
  const [edits, setEdits] = useState<Record<string, string>>({});
  const measureMutation = useMeasure();

  return (
    <div className="space-y-4">
      <p className="text-xs font-semibold text-amber-400 flex items-center gap-2">
        <AlertTriangle className="w-3.5 h-3.5" />
        MEASURE gate — select and optionally refine the branch to collapse
      </p>

      <div className="space-y-3">
        {branches.map((b) => (
          <label
            key={b.branch_id}
            className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
              selected === b.branch_id
                ? 'border-amber-500/60 bg-amber-500/10'
                : 'border-white/10 bg-black/20 hover:border-white/20'
            }`}
          >
            <input
              type="radio"
              name={`measure-${sessionId}`}
              value={b.branch_id}
              checked={selected === b.branch_id}
              onChange={() => setSelected(b.branch_id)}
              className="mt-1"
            />
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono text-gray-400">{b.branch_id}</span>
                <span className="text-gray-500 font-mono">
                  {(b.confidence * 100).toFixed(0)}%{b.stance ? ` · ${b.stance}` : ''}
                </span>
              </div>
              <textarea
                className="w-full text-sm text-gray-200 bg-black/30 rounded border border-white/10 p-2 resize-none
                           focus:border-amber-500/50 focus:outline-none"
                rows={2}
                value={edits[b.branch_id] ?? b.hypothesis}
                onChange={(e) => setEdits((prev) => ({ ...prev, [b.branch_id]: e.target.value }))}
                placeholder="Edit hypothesis before collapsing…"
              />
              {b.evidence && b.evidence.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {b.evidence.map((ev, i) => (
                    <span key={i} className="text-[10px] bg-gray-800 text-gray-400 px-1.5 py-0.5 rounded font-mono">
                      {ev}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </label>
        ))}
      </div>

      <input
        type="text"
        className="input-glass w-full text-sm"
        placeholder="Rationale for your selection…"
        value={rationale}
        onChange={(e) => setRationale(e.target.value)}
      />

      <button
        className="btn-primary px-6 py-2 text-sm flex items-center gap-2 disabled:opacity-50"
        disabled={!selected || measureMutation.isPending}
        onClick={() =>
          measureMutation.mutate(
            { sessionId, selectedBranchId: selected, reviewer: 'user', rationale },
            { onSuccess: () => onCollapsed?.() }
          )
        }
      >
        <CheckCircle2 className="w-4 h-4" />
        {measureMutation.isPending ? 'Collapsing…' : 'Collapse Measurement'}
      </button>

      {measureMutation.data && (
        <div className="text-xs text-green-400 bg-green-500/10 p-3 rounded border border-green-500/20">
          Collapsed to: <strong>{(measureMutation.data as { branch?: { hypothesis?: string } }).branch?.hypothesis}</strong>
        </div>
      )}
    </div>
  );
};

export default MeasurePanel;
