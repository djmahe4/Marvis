// frontend/src/features/research/panels/AggregateResultView.tsx
// Renders the custom-aggregate `result` (grouped domains, cross-referenced
// domains, resolved feed entries), extracted from ResearchAggregator.
// Purely presentational -- `result` is owned/controlled by the orchestrator.
import React from 'react';
import { Layers, Link2, Rss } from 'lucide-react';
import type { AggregateResult } from '../types';

interface AggregateResultViewProps {
  result: AggregateResult;
}

const AggregateResultView: React.FC<AggregateResultViewProps> = ({ result }) => {
  return (
    <>
      <div className="glass-panel p-6 rounded-xl border border-teal-500/30">
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
          <Layers className="w-6 h-6 text-teal-400" />
          Grouped Results
        </h2>
        <div className="flex gap-6 text-sm text-gray-300 mb-4">
          <span>Total found: <span className="font-mono text-teal-400">{result.total}</span></span>
          <span>Unique: <span className="font-mono text-teal-400">{result.unique}</span></span>
          <span>Domains: <span className="font-mono text-teal-400">{Object.keys(result.groups).length}</span></span>
        </div>
        <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
          {Object.entries(result.groups)
            .sort((a, b) => b[1].length - a[1].length)
            .map(([domain, urls]) => (
              <details key={domain} className="bg-black/30 rounded-lg p-3">
                <summary className="cursor-pointer font-medium text-gray-200 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    {domain || '(unknown domain)'}
                    {result.correlated_domains[domain] && (
                      <span
                        title={`Cross-referenced in: ${result.correlated_domains[domain].join(', ')}`}
                        className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30"
                      >
                        {result.correlated_domains[domain].length}x lists
                      </span>
                    )}
                  </span>
                  <span className="text-teal-400 font-mono text-sm">{urls.length}</span>
                </summary>
                <ul className="mt-2 space-y-1 text-xs text-gray-400 font-mono break-all">
                  {urls.map((url) => (
                    <li key={url}>{url}</li>
                  ))}
                </ul>
              </details>
            ))}
        </div>
      </div>

      {Object.keys(result.correlated_domains).length > 0 && (
        <div className="glass-panel p-6 rounded-xl border border-amber-500/30">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Link2 className="w-6 h-6 text-amber-400" />
            Cross-Referenced Domains
          </h2>
          <p className="text-sm text-gray-400 mb-4">
            Domains that appear in more than one source list — a signal of corroborated, widely-cited sources.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.entries(result.correlated_domains)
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

      {Object.keys(result.feed_entries).length > 0 && (
        <div className="glass-panel p-6 rounded-xl border border-purple-500/30">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Rss className="w-6 h-6 text-purple-400" />
            Resolved RSS/Atom Entries
          </h2>
          <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
            {Object.entries(result.feed_entries).map(([feedUrl, entries]) => (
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

export default AggregateResultView;
