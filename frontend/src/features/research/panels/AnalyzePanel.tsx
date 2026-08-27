// frontend/src/features/research/panels/AnalyzePanel.tsx
// "Run AI Analysis (On Command)" panel, extracted from ResearchAggregator.
// analyzeResult is controlled from the parent (it's part of the autosave
// payload and session-restore state); topic/status/in-flight are local UI
// state since they aren't persisted.
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import type { ReasoningConfig } from '../../../types';
import type { AnalyzeResult } from '../types';
import { useAnalyze } from '../hooks';
import MentionInput from '../../../ui/MentionInput';

interface AnalyzePanelProps {
  reasoningConfig?: ReasoningConfig | null;
  gatheredUrls: string[];
  analyzeResult: AnalyzeResult | null;
  onAnalyzeResultChange: (result: AnalyzeResult | null) => void;
}

const AnalyzePanel: React.FC<AnalyzePanelProps> = ({
  reasoningConfig,
  gatheredUrls,
  analyzeResult,
  onAnalyzeResultChange,
}) => {
  const [analyzeTopic, setAnalyzeTopic] = useState('');
  const [analyzeStatus, setAnalyzeStatus] = useState('');
  const navigate = useNavigate();
  const analyzeMutation = useAnalyze();

  const handleAnalyze = async () => {
    if (gatheredUrls.length === 0 && !analyzeTopic.trim()) {
      setAnalyzeStatus('Aggregate, run a curated step, or scrape a site first — or enter a topic.');
      return;
    }
    setAnalyzeStatus('Seeding reasoning loop and dispatching to Research Scout agent...');
    onAnalyzeResultChange(null);
    try {
      const data = await analyzeMutation.mutateAsync({
        urls: gatheredUrls.slice(0, 20),
        topic: analyzeTopic || null,
        reasoningConfig: reasoningConfig || null,
      });
      onAnalyzeResultChange(data);
      setAnalyzeStatus(
        `Task ${data.task_id} dispatched — ${data.branches.length} branch(es) initialised. See reasoning flow below.`
      );
      if (data.session_id) {
        navigate(`/run/${data.session_id}`);
      }
    } catch (err) {
      console.error(err);
      setAnalyzeStatus('Error starting analysis.');
    }
  };

  return (
    <div className="glass-panel p-6 rounded-xl border border-purple-500/30">
      <h2 className="text-2xl font-bold mb-2 flex items-center gap-2">
        <Zap className="w-6 h-6 text-purple-400" />
        Run AI Analysis (On Command)
      </h2>
      <p className="text-sm text-gray-400 mb-4">
        Seeds the quantum reasoning loop — using the active Circuit Builder config if you've
        applied one — then dispatches synthesis to the Research Scout agent. Runs only when you
        trigger it, never automatically. Currently gathered: {gatheredUrls.length} URL(s)
        from aggregated/scraped results above.
      </p>
      <div className="flex flex-col md:flex-row gap-4">
        <MentionInput
          type="text"
          className="input-glass flex-1"
          placeholder="Optional topic (e.g. 'recent phishing kit trends', @ for wiki)"
          value={analyzeTopic}
          onChange={(e) => setAnalyzeTopic(e.target.value)}
        />
        <button
          className="btn-primary px-6 py-2 whitespace-nowrap"
          onClick={handleAnalyze}
          disabled={analyzeMutation.isPending}
        >
          {analyzeMutation.isPending ? 'Dispatching...' : 'Run AI Analysis'}
        </button>
      </div>
      {analyzeStatus && <p className="text-sm text-gray-300 mt-3">{analyzeStatus}</p>}

      {analyzeResult && (
        <div className="mt-4 space-y-2">
          {analyzeResult.branches.map((branch) => (
            <div key={branch.branch_id} className="bg-black/30 rounded-lg p-3 text-sm flex items-center justify-between">
              <span className="text-gray-200">{branch.hypothesis}</span>
              <span className="text-purple-400 font-mono text-xs">{(branch.confidence * 100).toFixed(0)}% confidence</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AnalyzePanel;
