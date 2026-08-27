import React, { useMemo } from 'react';
import { GitBranch } from 'lucide-react';
import MermaidDiagram from '../../../ui/MermaidDiagram';
import { ExpandableText } from '../../../ui';
import type { AnalyzeResult } from '../types';

interface ReasoningFlowPanelProps {
  analyzeResult: AnalyzeResult;
}

function buildMermaid(result: AnalyzeResult): string {
  const lines: string[] = ['graph LR'];
  const rootId = 'ROOT';
  lines.push(`  ${rootId}["Task ${result.task_id.slice(0, 8)}..."]`);
  for (const b of result.branches) {
    const id = `B_${b.branch_id.replace(/-/g, '_').slice(0, 16)}`;
    const label = b.hypothesis.slice(0, 48).replace(/"/g, "'");
    const pct = (b.confidence * 100).toFixed(0);
    const color =
      b.confidence >= 0.7
        ? 'fill:#16a34a,color:#fff'
        : b.confidence >= 0.4
          ? 'fill:#d97706,color:#fff'
          : 'fill:#dc2626,color:#fff';
    lines.push(`  ${rootId} --> ${id}["${label}\n${pct}%"]`);
    lines.push(`  style ${id} ${color}`);
  }
  return lines.join('\n');
}

export const ReasoningFlowPanel: React.FC<ReasoningFlowPanelProps> = ({ analyzeResult }) => {
  const chart = useMemo(() => buildMermaid(analyzeResult), [analyzeResult]);

  return (
    <div className="glass-panel p-6 rounded-xl border border-purple-500/30">
      <h2 className="text-xl font-bold mb-3 flex items-center gap-2">
        <GitBranch className="w-5 h-5 text-purple-400" />
        Circuit Reasoning Flow
        {analyzeResult.session_id && (
          <span className="text-xs text-gray-500 font-normal ml-2 font-mono">
            session: {analyzeResult.session_id.slice(0, 8)}...
          </span>
        )}
      </h2>
      <p className="text-xs text-gray-500 mb-4">
        Live branch graph from the quantum reasoning loop. Confidence &gt;= 70% = green, 40-70% = amber, &lt; 40% = red.
      </p>
      <MermaidDiagram chart={chart} className="overflow-x-auto" />
      <div className="mt-3 flex flex-wrap gap-3">
        {analyzeResult.branches.map((b) => (
          <div
            key={b.branch_id}
            className="text-xs bg-black/30 rounded px-2.5 py-1.5 flex items-start gap-2 max-w-md"
          >
            <span className="text-gray-300 font-mono font-semibold shrink-0">{(b.confidence * 100).toFixed(0)}%</span>
            <span className="text-gray-400">
              <ExpandableText text={b.hypothesis} maxChars={80} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ReasoningFlowPanel;
