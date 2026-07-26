// frontend/src/features/research/panels/CustomAggregatePanel.tsx
// "Source List Research" (custom aggregate) panel, extracted from
// ResearchAggregator. filterDomain/persist are controlled from the parent
// because the curated pipeline and scraper panels reuse them and they're
// part of the session save payload; `result` is likewise controlled since
// AggregateResultView and autosave both depend on it.
//
// SearchSourcesPanel (below, named export) is the separate "Search Saved
// Sources" section -- it shared a useState block with the aggregate form in
// the pre-decomposition file, but visually it renders last on the page (after
// the scraper panel), so it's kept as its own component to preserve layout
// order while still living next to its sibling here.
import React, { useState } from 'react';
import { Telescope, Search } from 'lucide-react';
import { useAggregate, useSearchSources } from '../hooks';
import type { AggregateResult, SourceRecord } from '../types';

interface CustomAggregatePanelProps {
  filterDomain: string;
  onFilterDomainChange: (value: string) => void;
  persist: boolean;
  onPersistChange: (value: boolean) => void;
  onResultChange: (result: AggregateResult | null) => void;
}

const CustomAggregatePanel: React.FC<CustomAggregatePanelProps> = ({
  filterDomain,
  onFilterDomainChange,
  persist,
  onPersistChange,
  onResultChange,
}) => {
  const [listUrls, setListUrls] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const aggregateMutation = useAggregate();

  const handleAggregate = async () => {
    const urls = listUrls
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length === 0) {
      setStatusMessage('Enter at least one source list URL.');
      return;
    }
    setStatusMessage('Aggregating sources...');
    onResultChange(null);
    try {
      const data = await aggregateMutation.mutateAsync({
        list_urls: urls,
        filter_domain: filterDomain || null,
        persist,
      });
      onResultChange(data);
      const correlatedCount = Object.keys(data.correlated_domains).length;
      setStatusMessage(
        `Found ${data.unique} unique URLs across ${Object.keys(data.groups).length} domains ` +
          `(${correlatedCount} cross-referenced).`
      );
    } catch (err) {
      console.error(err);
      setStatusMessage('Error aggregating sources.');
    }
  };

  return (
    <div className="glass-panel p-6 rounded-xl">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
        <Telescope className="w-6 h-6 text-teal-400" />
        Source List Research
      </h2>
      <p className="text-sm text-gray-400 mb-4">
        Paste GitHub source-list URLs (one per line) — README/blob/tree links work.
        Every URL referenced in those documents will be extracted, deduplicated, and
        grouped by domain.
      </p>
      <textarea
        className="input-glass w-full h-28 resize-none font-mono text-sm"
        placeholder={'https://github.com/netbiosX/CyberSec-Blogs/blob/main/README.md\nhttps://github.com/mr-r3b00t/cyber_rss/tree/main'}
        value={listUrls}
        onChange={(e) => setListUrls(e.target.value)}
      />
      <div className="flex flex-col md:flex-row gap-4 mt-4">
        <input
          type="text"
          className="input-glass flex-1"
          placeholder="Optional domain filter (e.g. medium.com)"
          value={filterDomain}
          onChange={(e) => onFilterDomainChange(e.target.value)}
        />
        <div className="flex items-center gap-2 text-sm text-gray-300 whitespace-nowrap">
          <input
            type="checkbox"
            id="persist"
            checked={persist}
            onChange={(e) => onPersistChange(e.target.checked)}
            className="rounded bg-gray-800 border-gray-600 text-teal-500 focus:ring-teal-500"
          />
          <label htmlFor="persist">Persist to index</label>
        </div>
      </div>
      <div className="flex items-center justify-between mt-4">
        <button className="btn-primary px-6 py-2" onClick={handleAggregate} disabled={aggregateMutation.isPending}>
          {aggregateMutation.isPending ? 'Aggregating...' : 'Aggregate'}
        </button>
        {statusMessage && <span className="text-sm text-gray-300">{statusMessage}</span>}
      </div>
    </div>
  );
};

export const SearchSourcesPanel: React.FC = () => {
  const [sourceQuery, setSourceQuery] = useState('');
  const [sources, setSources] = useState<SourceRecord[] | null>(null);
  const searchMutation = useSearchSources();

  const handleSearchSources = async () => {
    try {
      const data = await searchMutation.mutateAsync(sourceQuery);
      setSources(data);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="glass-panel p-6 rounded-xl">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
        <Search className="w-6 h-6 text-indigo-400" />
        Search Saved Sources
      </h2>
      <div className="flex gap-2 mb-4">
        <input
          type="text"
          className="input-glass flex-1"
          placeholder="Search by URL, domain, or keyword..."
          value={sourceQuery}
          onChange={(e) => setSourceQuery(e.target.value)}
        />
        <button className="btn-glass px-6 py-2" onClick={handleSearchSources} disabled={searchMutation.isPending}>
          {searchMutation.isPending ? 'Searching...' : 'Search'}
        </button>
      </div>
      {sources && (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {sources.length === 0 && <p className="text-sm text-gray-500">No saved sources matched.</p>}
          {sources.map((source) => (
            <div key={source.url} className="flex items-center justify-between text-xs bg-black/30 rounded-lg p-2">
              <span className="font-mono text-gray-300 truncate mr-4">{source.url}</span>
              <span className="text-teal-400 whitespace-nowrap">{source.domain}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CustomAggregatePanel;
