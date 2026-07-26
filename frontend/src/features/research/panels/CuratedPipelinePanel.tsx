// frontend/src/features/research/panels/CuratedPipelinePanel.tsx
// "Curated Pipeline — Step Through" panel plus its Step Results and
// cumulative cross-referenced-domains/feed-entries displays, extracted from
// ResearchAggregator. stepResults/stepOrder are controlled from the parent
// because ClusterBoard's availableItems and the gathered-URLs count
// (consumed by AnalyzePanel) are derived from them at the orchestrator
// level.
import React, { useEffect, useState } from 'react';
import { Sparkles, Layers, Link2, Rss } from 'lucide-react';
import { useAggregate, useDefaultSources } from '../hooks';
import type { AggregateResult, FeedEntry } from '../types';

interface CuratedPipelinePanelProps {
  filterDomain: string;
  persist: boolean;
  activeSessionId: string | null;
  stepResults: Record<string, AggregateResult>;
  onStepResultsChange: (stepResults: Record<string, AggregateResult>) => void;
  stepOrder: string[];
  onStepOrderChange: (stepOrder: string[]) => void;
}

const CuratedPipelinePanel: React.FC<CuratedPipelinePanelProps> = ({
  filterDomain,
  persist,
  activeSessionId,
  stepResults,
  onStepResultsChange,
  stepOrder,
  onStepOrderChange,
}) => {
  const defaultSourcesQuery = useDefaultSources();
  const defaultLabels = defaultSourcesQuery.data ? Object.keys(defaultSourcesQuery.data) : null;
  const [pendingLabel, setPendingLabel] = useState('');
  const [runningLabel, setRunningLabel] = useState<string | null>(null);
  const [stepStatus, setStepStatus] = useState('');
  const aggregateMutation = useAggregate();

  const remainingLabels = (defaultLabels ?? []).filter((l) => !stepOrder.includes(l));

  // Keep pendingLabel pointed at the next not-yet-run curated source,
  // whether that's because default labels just loaded or a session restore
  // changed stepOrder underneath us. Mirrors the original applyPendingLabel
  // logic that ran both on "Load Curated Sources" and on session load.
  useEffect(() => {
    if (!defaultLabels) return;
    if (!remainingLabels.includes(pendingLabel)) {
      setPendingLabel(remainingLabels[0] ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultLabels, stepOrder]);

  const handleLoadDefaultLabels = () => {
    setStepStatus('Loading curated source list...');
    defaultSourcesQuery
      .refetch()
      .then((res) => {
        if (res.data) {
          const labels = Object.keys(res.data);
          setStepStatus(`Loaded ${labels.length} curated sources. Pick one to run.`);
        } else {
          setStepStatus('Failed to load curated sources.');
        }
      })
      .catch((err) => {
        console.error(err);
        setStepStatus('Error loading curated sources.');
      });
  };

  const handleRunPendingLabel = async () => {
    if (!pendingLabel) return;
    const finishedLabel = pendingLabel;
    setRunningLabel(finishedLabel);
    setStepStatus(`Running ${finishedLabel}...`);
    try {
      const data = await aggregateMutation.mutateAsync({
        use_default: true,
        source_label: finishedLabel,
        filter_domain: filterDomain || null,
        persist,
        session_id: activeSessionId,
      });
      onStepResultsChange({ ...stepResults, [finishedLabel]: data });
      setStepStatus(
        `${finishedLabel}: ${data.unique} unique URLs across ${Object.keys(data.groups).length} domains. ` +
          `Review below, then pick the next source when ready.`
      );
      const nextOrder = stepOrder.includes(finishedLabel) ? stepOrder : [...stepOrder, finishedLabel];
      onStepOrderChange(nextOrder);
      const remaining = (defaultLabels ?? []).filter((l) => !nextOrder.includes(l));
      setPendingLabel(remaining[0] ?? '');
    } catch (err) {
      console.error(err);
      setStepStatus(`Failed to run ${finishedLabel}.`);
    } finally {
      setRunningLabel(null);
    }
  };

  // Cumulative cross-referencing across whichever steps have been run so far.
  const cumulativeDomainLabels: Record<string, string[]> = {};
  for (const [label, stepResult] of Object.entries(stepResults)) {
    for (const domain of Object.keys(stepResult.groups)) {
      if (!cumulativeDomainLabels[domain]) cumulativeDomainLabels[domain] = [];
      cumulativeDomainLabels[domain].push(label);
    }
  }
  const cumulativeCorrelated = Object.fromEntries(
    Object.entries(cumulativeDomainLabels).filter(([, labels]) => labels.length > 1)
  );
  const cumulativeFeedEntries: Record<string, FeedEntry[]> = {};
  for (const stepResult of Object.values(stepResults)) {
    Object.assign(cumulativeFeedEntries, stepResult.feed_entries);
  }

  return (
    <>
      <div className="glass-panel p-6 rounded-xl border border-teal-500/30">
        <h2 className="text-2xl font-bold mb-2 flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-teal-400" />
          Curated Pipeline — Step Through
        </h2>
        <p className="text-sm text-gray-400 mb-4">
          Runs one curated source at a time (fetching all six in one shot is slow and hard to
          review). Pick a source, run it, look over the results, then choose the next one when
          you're ready.
        </p>

        {!defaultLabels && (
          <button className="btn-glass px-6 py-2 border-teal-500/50 text-teal-400" onClick={handleLoadDefaultLabels}>
            Load Curated Sources
          </button>
        )}

        {defaultLabels && (
          <div className="flex flex-col md:flex-row gap-3 items-start md:items-center">
            <select
              className="input-glass flex-1"
              value={pendingLabel}
              onChange={(e) => setPendingLabel(e.target.value)}
              disabled={remainingLabels.length === 0}
            >
              {remainingLabels.length === 0 && <option value="">All sources completed</option>}
              {remainingLabels.map((label) => (
                <option key={label} value={label}>{label}</option>
              ))}
            </select>
            <button
              className="btn-primary px-6 py-2 whitespace-nowrap"
              onClick={handleRunPendingLabel}
              disabled={!pendingLabel || runningLabel !== null}
            >
              {runningLabel ? `Running ${runningLabel}...` : 'Run Selected Source'}
            </button>
          </div>
        )}

        {stepStatus && <p className="text-sm text-gray-300 mt-3">{stepStatus}</p>}

        {stepOrder.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-4">
            {stepOrder.map((label) => (
              <span key={label} className="text-xs px-2 py-1 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30">
                ✓ {label} ({stepResults[label]?.unique ?? 0})
              </span>
            ))}
          </div>
        )}
      </div>

      {stepOrder.length > 0 && (
        <div className="glass-panel p-6 rounded-xl border border-teal-500/30">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Layers className="w-6 h-6 text-teal-400" />
            Step Results
          </h2>
          <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
            {stepOrder.map((label) => {
              const stepResult = stepResults[label];
              return (
                <details key={label} className="bg-black/30 rounded-lg p-3">
                  <summary className="cursor-pointer font-medium text-gray-200 flex items-center justify-between">
                    <span>{label}</span>
                    <span className="text-teal-400 font-mono text-sm">
                      {stepResult.unique} unique / {Object.keys(stepResult.groups).length} domains
                    </span>
                  </summary>
                  <div className="mt-2 space-y-2">
                    {Object.entries(stepResult.groups)
                      .sort((a, b) => b[1].length - a[1].length)
                      .map(([domain, urls]) => (
                        <details key={domain} className="bg-black/20 rounded p-2 ml-2">
                          <summary className="cursor-pointer text-sm text-gray-300 flex items-center justify-between">
                            <span>{domain || '(unknown domain)'}</span>
                            <span className="text-teal-400 font-mono text-xs">{urls.length}</span>
                          </summary>
                          <ul className="mt-1 space-y-1 text-xs text-gray-500 font-mono break-all">
                            {urls.map((url) => (
                              <li key={url}>{url}</li>
                            ))}
                          </ul>
                        </details>
                      ))}
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      )}

      {Object.keys(cumulativeCorrelated).length > 0 && (
        <div className="glass-panel p-6 rounded-xl border border-amber-500/30">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Link2 className="w-6 h-6 text-amber-400" />
            Cross-Referenced Domains (across completed steps)
          </h2>
          <p className="text-sm text-gray-400 mb-4">
            Domains that showed up in more than one of the curated sources you've run so far.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.entries(cumulativeCorrelated)
              .sort((a, b) => b[1].length - a[1].length)
              .map(([domain, labels]) => (
                <div key={domain} className="bg-black/30 rounded-lg p-3 text-sm">
                  <div className="font-medium text-gray-200">{domain}</div>
                  <div className="text-xs text-gray-500 mt-1">{labels.join(' · ')}</div>
                </div>
              ))}
          </div>
        </div>
      )}

      {Object.keys(cumulativeFeedEntries).length > 0 && (
        <div className="glass-panel p-6 rounded-xl border border-purple-500/30">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Rss className="w-6 h-6 text-purple-400" />
            Resolved RSS/Atom Entries
          </h2>
          <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
            {Object.entries(cumulativeFeedEntries).map(([feedUrl, entries]) => (
              <details key={feedUrl} className="bg-black/30 rounded-lg p-3">
                <summary className="cursor-pointer font-medium text-gray-200 flex items-center justify-between">
                  <span className="truncate mr-4 font-mono text-xs">{feedUrl}</span>
                  <span className="text-purple-400 font-mono text-sm">{entries.length}</span>
                </summary>
                <ul className="mt-2 space-y-2 text-xs">
                  {entries.map((entry) => (
                    <li key={entry.link} className="text-gray-300">
                      <a
                        href={entry.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-purple-300 underline decoration-dotted"
                      >
                        {entry.title || entry.link}
                      </a>
                      {entry.published && (
                        <span className="text-gray-500 ml-2">{entry.published}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

export default CuratedPipelinePanel;
