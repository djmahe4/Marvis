import React, { useState } from 'react';
import { Telescope, Layers, Search, Rss, Link2, Sparkles, Globe } from 'lucide-react';

interface FeedEntry {
  title: string;
  link: string;
  published: string;
  source_feed: string;
}

interface AggregateResult {
  total: number;
  unique: number;
  groups: Record<string, string[]>;
  per_list: Record<string, { fetched: boolean; found: number }>;
  feed_entries: Record<string, FeedEntry[]>;
  correlated_domains: Record<string, string[]>;
}

interface ScrapedPost {
  title: string;
  link: string;
  text: string;
}

interface ScrapeResult {
  homepage: string;
  posts: ScrapedPost[];
}

interface SourceRecord {
  url: string;
  domain: string;
  source_list: string;
  keywords: string[];
  created_at: string;
}

const apiBase = () => {
  const host = window.location.hostname ? `${window.location.hostname}:8000` : 'localhost:8000';
  return `${window.location.protocol}//${host}`;
};

const ResearchAggregator: React.FC = () => {
  const [listUrls, setListUrls] = useState('');
  const [filterDomain, setFilterDomain] = useState('');
  const [persist, setPersist] = useState(true);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [result, setResult] = useState<AggregateResult | null>(null);

  const [sourceQuery, setSourceQuery] = useState('');
  const [sources, setSources] = useState<SourceRecord[] | null>(null);
  const [searching, setSearching] = useState(false);

  const [homepageUrl, setHomepageUrl] = useState('');
  const [postLimit, setPostLimit] = useState(5);
  const [scraping, setScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState('');
  const [scrapeResult, setScrapeResult] = useState<ScrapeResult | null>(null);

  const runAggregate = async (body: Record<string, unknown>, pendingMessage: string) => {
    setLoading(true);
    setStatusMessage(pendingMessage);
    setResult(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/aggregate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        const data: AggregateResult = await response.json();
        setResult(data);
        const correlatedCount = Object.keys(data.correlated_domains).length;
        setStatusMessage(
          `Found ${data.unique} unique URLs across ${Object.keys(data.groups).length} domains ` +
            `(${correlatedCount} cross-referenced).`
        );
      } else {
        setStatusMessage('Aggregation failed.');
      }
    } catch (err) {
      console.error(err);
      setStatusMessage('Error aggregating sources.');
    } finally {
      setLoading(false);
    }
  };

  const handleAggregate = async () => {
    const urls = listUrls
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length === 0) {
      setStatusMessage('Enter at least one source list URL.');
      return;
    }
    await runAggregate(
      { list_urls: urls, filter_domain: filterDomain || null, persist },
      'Aggregating sources...'
    );
  };

  const handleRunDefaultPipeline = async () => {
    await runAggregate(
      { use_default: true, filter_domain: filterDomain || null, persist },
      'Running curated pipeline (CyberSec-Blogs, cyber-threat-intel-rss-feeds, awesome_threat_intel_blogs, cyber_rss, allinfosecnews_sources)...'
    );
  };

  const handleScrapeSite = async () => {
    if (!homepageUrl.trim()) {
      setScrapeStatus('Enter a homepage URL.');
      return;
    }
    setScraping(true);
    setScrapeStatus('Discovering latest posts and extracting content...');
    setScrapeResult(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/scrape`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          homepage_url: homepageUrl.trim(),
          post_limit: postLimit,
          persist,
        }),
      });
      if (response.ok) {
        const data: ScrapeResult = await response.json();
        setScrapeResult(data);
        setScrapeStatus(`Extracted ${data.posts.length} post(s) from ${homepageUrl}.`);
      } else {
        setScrapeStatus('Scrape failed.');
      }
    } catch (err) {
      console.error(err);
      setScrapeStatus('Error scraping site.');
    } finally {
      setScraping(false);
    }
  };

  const handleSearchSources = async () => {
    setSearching(true);
    try {
      const response = await fetch(
        `${apiBase()}/api/v1/research/sources?query=${encodeURIComponent(sourceQuery)}`
      );
      if (response.ok) {
        setSources(await response.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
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
            onChange={(e) => setFilterDomain(e.target.value)}
          />
          <div className="flex items-center gap-2 text-sm text-gray-300 whitespace-nowrap">
            <input
              type="checkbox"
              id="persist"
              checked={persist}
              onChange={(e) => setPersist(e.target.checked)}
              className="rounded bg-gray-800 border-gray-600 text-teal-500 focus:ring-teal-500"
            />
            <label htmlFor="persist">Persist to index</label>
          </div>
        </div>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between mt-4 gap-3">
          <div className="flex gap-3">
            <button className="btn-primary px-6 py-2" onClick={handleAggregate} disabled={loading}>
              {loading ? 'Aggregating...' : 'Aggregate'}
            </button>
            <button
              className="btn-glass px-6 py-2 border-teal-500/50 text-teal-400 hover:bg-teal-500/10 flex items-center gap-2"
              onClick={handleRunDefaultPipeline}
              disabled={loading}
            >
              <Sparkles className="w-4 h-4" /> Run Curated Pipeline
            </button>
          </div>
          {statusMessage && <span className="text-sm text-gray-300">{statusMessage}</span>}
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Curated Pipeline runs netbiosX/CyberSec-Blogs, iNadeemDev/cyber-threat-intel-rss-feeds,
          muchdogesec/awesome_threat_intel_blogs, mr-r3b00t/cyber_rss, and lwkb808/allinfosecnews_sources
          by default, resolving any RSS/Atom feeds it finds and correlating domains seen across multiple lists.
        </p>
      </div>

      {result && (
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
      )}

      {result && Object.keys(result.correlated_domains).length > 0 && (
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

      {result && Object.keys(result.feed_entries).length > 0 && (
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
          <button className="btn-primary px-6 py-2" onClick={handleScrapeSite} disabled={scraping}>
            {scraping ? 'Scraping...' : 'Scrape Latest Posts'}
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
                <p className="text-xs text-gray-400 whitespace-pre-line">
                  {post.text.slice(0, 600)}
                  {post.text.length > 600 ? '…' : ''}
                </p>
              </details>
            ))}
          </div>
        )}
      </div>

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
          <button className="btn-glass px-6 py-2" onClick={handleSearchSources} disabled={searching}>
            {searching ? 'Searching...' : 'Search'}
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
    </div>
  );
};

export default ResearchAggregator;
