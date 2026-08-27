import React from 'react';
import { GitBranch, Database } from 'lucide-react';
import { Drawer, Spinner, Badge } from '../../../ui';
import GatherSection from '../panels/GatherSection';
import { useResearchIndex } from './hooks';
import type { AggregateResult, ScrapeResult } from '../types';

interface SourcesDrawerProps {
  open: boolean;
  onClose: () => void;
  gatherProps: {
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
  };
}

/** "Add Sources" -- hosts the curated pipeline / source-list / scrape /
 * saved-source-search tabs (GatherSection, unchanged), plus a browsable
 * index of the curated GitHub blog lists and how many sources have been
 * indexed from each domain so far. */
export const SourcesDrawer: React.FC<SourcesDrawerProps> = ({ open, onClose, gatherProps }) => {
  const indexQuery = useResearchIndex();

  return (
    <Drawer open={open} onClose={onClose} title="Sources" side="right" width="max-w-2xl">
      <div className="space-y-6">
        <section>
          <h3 className="text-sm font-semibold text-gray-200 mb-2 flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-gray-400" />
            GitHub blog lists &amp; indexed sites
          </h3>
          {indexQuery.isLoading && <Spinner label="Loading index..." />}
          {indexQuery.data && (
            <div className="space-y-2">
              <p className="text-xs text-gray-500">
                {indexQuery.data.total_sources} sources indexed from {Object.keys(indexQuery.data.domain_counts).length} domains
              </p>
              <div className="flex flex-wrap gap-1">
                {Object.entries(indexQuery.data.domain_counts)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 20)
                  .map(([domain, count]) => (
                    <Badge key={domain} color="teal">
                      {domain} · {count}
                    </Badge>
                  ))}
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {indexQuery.data.default_lists.map((list) => (
                  <div key={list.name} className="text-xs text-gray-400 flex items-center gap-2">
                    <Database className="w-3 h-3 text-gray-600 shrink-0" />
                    <span className="truncate">{list.name}</span>
                    <span className="text-gray-600 ml-auto shrink-0">{list.entries.length} entries</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <GatherSection {...gatherProps} />
      </div>
    </Drawer>
  );
};

export default SourcesDrawer;
