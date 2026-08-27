import React, { useState } from 'react';
import { Boxes, Sliders, Wand2, Download, Settings2 } from 'lucide-react';
import { DropdownMenu, Modal, type DropdownMenuItem } from '../../../ui';
import AnalyzePanel from '../panels/AnalyzePanel';
import ReasoningFlowPanel from '../panels/ReasoningFlowPanel';
import ClusterBoard from '../ClusterBoard';
import type { ReasoningConfig, ResearchCluster } from '../../../types';
import type { AnalyzeResult } from '../types';

interface ToolsMenuProps {
  reasoningConfig?: ReasoningConfig | null;
  gatheredUrls: string[];
  analyzeResult: AnalyzeResult | null;
  onAnalyzeResultChange: (r: AnalyzeResult | null) => void;
  activeSessionId: string | null;
  clusters: ResearchCluster[];
  onClustersChange: (c: ResearchCluster[]) => void;
  availableItems: { value: string; kind: string }[];
  onExport: () => void;
}

/** Advanced dropdown for chaos/quantum parameters, the quantum-circuit
 * analysis flow, and the cluster board -- kept out of the main chat stage
 * per "keep the heavy controls out of the main view". */
export const ToolsMenu: React.FC<ToolsMenuProps> = ({
  reasoningConfig,
  gatheredUrls,
  analyzeResult,
  onAnalyzeResultChange,
  activeSessionId,
  clusters,
  onClustersChange,
  availableItems,
  onExport,
}) => {
  const [modal, setModal] = useState<'analyze' | 'clusters' | null>(null);

  const items: DropdownMenuItem[] = [
    { label: 'Quantum analysis', icon: Wand2, onSelect: () => setModal('analyze') },
    { label: 'Cluster board', icon: Boxes, onSelect: () => setModal('clusters') },
    { label: 'Export', icon: Download, onSelect: onExport },
  ];

  return (
    <>
      <DropdownMenu
        align="right"
        trigger={
          <button className="btn-glass px-3 py-2 flex items-center gap-2 text-sm">
            <Sliders className="w-4 h-4" /> Tools
          </button>
        }
        items={items}
      />

      <Modal open={modal === 'analyze'} onClose={() => setModal(null)} title="Quantum Analysis">
        <div className="space-y-4">
          {reasoningConfig && (
            <div className="text-xs text-gray-400 flex items-center gap-2">
              <Settings2 className="w-3.5 h-3.5" />
              {reasoningConfig.branches} branches · {(reasoningConfig.entanglement_strength * 100).toFixed(0)}%
              entanglement · depth {reasoningConfig.reasoning_depth}
              <a href="/circuits" className="text-purple-400 hover:underline ml-auto">Edit circuit →</a>
            </div>
          )}
          <AnalyzePanel
            reasoningConfig={reasoningConfig}
            gatheredUrls={gatheredUrls}
            analyzeResult={analyzeResult}
            onAnalyzeResultChange={onAnalyzeResultChange}
          />
          {analyzeResult && <ReasoningFlowPanel analyzeResult={analyzeResult} />}
        </div>
      </Modal>

      <Modal open={modal === 'clusters'} onClose={() => setModal(null)} title="Cluster Board">
        <ClusterBoard
          sessionId={activeSessionId}
          clusters={clusters}
          onClustersChange={onClustersChange}
          availableItems={availableItems}
        />
      </Modal>
    </>
  );
};

export default ToolsMenu;
