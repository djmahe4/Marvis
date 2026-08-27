// frontend/src/features/research/panels/ScraperPanel.tsx
// "Scrape Homepage (No RSS)" panel, extracted from ResearchAggregator.
// scrapeResults/lastScrapeKey are controlled from the parent since they're
// part of the autosave payload and feed the gathered-URLs count used by
// AnalyzePanel.
import React, { useState } from 'react';
import { Globe } from 'lucide-react';
import { ExpandableText } from '../../../ui';
import { useScrapeSite } from '../hooks';
import type { ScrapeResult } from '../types';

interface ScraperPanelProps {
  persist: boolean;
  scrapeResults: Record<string, ScrapeResult>;
  onScrapeResultsChange: (scrapeResults: Record<string, ScrapeResult>) => void;
  lastScrapeKey: string | null;
  onLastScrapeKeyChange: (key: string | null) => void;
}

const ScraperPanel: React.FC<ScraperPanelProps> = ({
  persist,
  scrapeResults,
  onScrapeResultsChange,
  lastScrapeKey,
  onLastScrapeKeyChange,
}) => {
  const [homepageUrl, setHomepageUrl] = useState('');
  const [postLimit, setPostLimit] = useState(5);
  const [scrapeStatus, setScrapeStatus] = useState('');
  const scrapeMutation = useScrapeSite();

  const scrapeResult = lastScrapeKey ? scrapeResults[lastScrapeKey] ?? null : null;

  const handleScrapeSite = async () => {
    if (!homepageUrl.trim()) {
      setScrapeStatus('Enter a homepage URL.');
      return;
    }
    setScrapeStatus('Discovering latest posts and extracting content...');
    const homepageKey = homepageUrl.trim();
    try {
      const data = await scrapeMutation.mutateAsync({ homepageUrl: homepageKey, postLimit, persist });
      onScrapeResultsChange({ ...scrapeResults, [homepageKey]: data });
      onLastScrapeKeyChange(homepageKey);
      setScrapeStatus(`Extracted ${data.posts.length} post(s) from ${homepageUrl}.`);
    } catch (err) {
      console.error(err);
      setScrapeStatus('Error scraping site.');
    }
  };

  return (
    <div className="glass-panel p-6 rounded-xl">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
        <Globe className="w-6 h-6 text-cyan-400" />
        Scrape Homepage (No RSS)
      </h2>
      <p className="text-sm text-gray-400 mb-4">
        For sites without a feed (newsletter homepages, standalone blogs): fetches the
        homepage, discovers likely post links, then extracts each post's title and text.
        Requests to the same domain are throttled and robots.txt is honored.
      </p>
      <div className="flex flex-col md:flex-row gap-4">
        <input
          type="text"
          className="input-glass flex-1"
          placeholder="https://blog.example.com/"
          value={homepageUrl}
          onChange={(e) => setHomepageUrl(e.target.value)}
        />
        <input
          type="number"
          min={1}
          max={20}
          className="input-glass w-full md:w-32"
          value={postLimit}
          onChange={(e) => setPostLimit(Number(e.target.value) || 1)}
        />
      </div>
      <div className="flex items-center justify-between mt-4">
        <button className="btn-primary px-6 py-2" onClick={handleScrapeSite} disabled={scrapeMutation.isPending}>
          {scrapeMutation.isPending ? 'Scraping...' : 'Scrape Latest Posts'}
        </button>
        {scrapeStatus && <span className="text-sm text-gray-300">{scrapeStatus}</span>}
      </div>

      {scrapeResult && (
        <div className="space-y-3 mt-6 max-h-96 overflow-y-auto pr-2">
          {scrapeResult.posts.length === 0 && (
            <p className="text-sm text-gray-500">No posts discovered on this homepage.</p>
          )}
          {scrapeResult.posts.map((post) => (
            <details key={post.link} className="bg-black/30 rounded-lg p-3">
              <summary className="cursor-pointer font-medium text-gray-200">
                {post.title}
              </summary>
              <a
                href={post.link}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-xs text-cyan-400 mt-1 mb-2 underline decoration-dotted break-all"
              >
                {post.link}
              </a>
              <div className="text-xs text-gray-400 whitespace-pre-line mt-1">
                <ExpandableText text={post.text} maxChars={400} />
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
};

export default ScraperPanel;
