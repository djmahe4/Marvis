import React, { useState } from 'react';
import { Database } from 'lucide-react';
import CustomAggregatePanel, { SearchSourcesPanel } from './CustomAggregatePanel';
import CuratedPipelinePanel from './CuratedPipelinePanel';
import ScraperPanel from './ScraperPanel';
import AggregateResultView from './AggregateResultView';
import type { AggregateResult, ScrapeResult } from '../types';

type Tab = 'curated' | 'source-lists' | 'scrape' | 'search';

interface GatherSectionProps {
  filterDomain: string;
  onFilterDomainChange: (v: string) => void;
  persist: boolean;
  onPersistChange: (v: boolean) => void;
  result: AggregateResult | null;
  onResultChange: (r: AggregateResult | null) => void;
  activeSessionId: string | null;
  stepResults: Record<string, AggregateResult>;
  onStepResultsChange: (s: Record<string, AggregateResult>) => void;
  stepOrder: string[];
  onStepOrderChange: (o: string[]) => void;
  scrapeResults: Record<string, ScrapeResult>;
  onScrapeResultsChange: (r: Record<string, ScrapeResult>) => void;
  lastScrapeKey: string | null;
  onLastScrapeKeyChange: (k: string | null) => void;
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'curated', label: 'Curated Pipeline' },
  { id: 'source-lists', label: 'Source Lists' },
  { id: 'scrape', label: 'Scrape' },
  { id: 'search', label: 'Search Saved' },
];

export const GatherSection: React.FC<GatherSectionProps> = (props) => {
  const [activeTab, setActiveTab] = useState<Tab>('curated');

  return (
    <div className="glass-panel rounded-xl border border-teal-500/20 overflow-hidden">
      <div className="px-6 pt-5">
        <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
          <Database className="w-5 h-5 text-teal-400" />
          Gather Sources
        </h2>
        <div className="flex gap-1 border-b border-white/5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-sm rounded-t-lg transition-colors ${
                activeTab === tab.id
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30 border-b-0 -mb-px'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6 space-y-6">
        {activeTab === 'curated' && (
          <CuratedPipelinePanel
            filterDomain={props.filterDomain}
            persist={props.persist}
            activeSessionId={props.activeSessionId}
            stepResults={props.stepResults}
            onStepResultsChange={props.onStepResultsChange}
            stepOrder={props.stepOrder}
            onStepOrderChange={props.onStepOrderChange}
          />
        )}
        {activeTab === 'source-lists' && (
          <>
            <CustomAggregatePanel
              filterDomain={props.filterDomain}
              onFilterDomainChange={props.onFilterDomainChange}
              persist={props.persist}
              onPersistChange={props.onPersistChange}
              onResultChange={props.onResultChange}
            />
            {props.result && <AggregateResultView result={props.result} />}
          </>
        )}
        {activeTab === 'scrape' && (
          <ScraperPanel
            persist={props.persist}
            scrapeResults={props.scrapeResults}
            onScrapeResultsChange={props.onScrapeResultsChange}
            lastScrapeKey={props.lastScrapeKey}
            onLastScrapeKeyChange={props.onLastScrapeKeyChange}
          />
        )}
        {activeTab === 'search' && <SearchSourcesPanel />}
      </div>
    </div>
  );
};

export default GatherSection;
