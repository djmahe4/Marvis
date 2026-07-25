import React, { useState, useEffect, useRef } from 'react';
import { Telescope, Layers, Search, Rss, Link2, Sparkles, Globe, Zap, Save, FolderOpen, Plus, Trash2 } from 'lucide-react';
import type { ReasoningConfig, ResearchSession, ResearchCluster } from '../App';
import { apiBase } from '../lib/api';
import ClusterBoard from './ClusterBoard';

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

interface AnalyzeBranch {
  branch_id: string;
  hypothesis: string;
  confidence: number;
  evidence: string[];
}

interface AnalyzeResult {
  session_id: string;
  task_id: string;
  branches: AnalyzeBranch[];
}

interface SessionSummary {
  session_id: string;
  name: string;
  step_count: number;
  cluster_count: number;
  created_at: string;
  updated_at: string;
}

interface ResearchAggregatorProps {
  reasoningConfig?: ReasoningConfig | null;
  activeSessionId?: string | null;
  onSessionChange?: (sessionId: string | null) => void;
  onRestoreReasoningConfig?: (config: ReasoningConfig) => void;
}

const ResearchAggregator: React.FC<ResearchAggregatorProps> = ({
  reasoningConfig,
  activeSessionId = null,
  onSessionChange,
  onRestoreReasoningConfig,
}) => {
  const [listUrls, setListUrls] = useState('');
  const [filterDomain, setFilterDomain] = useState('');
  const [persist, setPersist] = useState(true);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [result, setResult] = useState<AggregateResult | null>(null);

  const [sourceQuery, setSourceQuery] = useState('');
  const [sources, setSources] = useState<SourceRecord[] | null>(null);
  const [searching, setSearching] = useState(false);

  const [defaultLabels, setDefaultLabels] = useState<string[] | null>(null);
  const [pendingLabel, setPendingLabel] = useState('');
  const [stepResults, setStepResults] = useState<Record<string, AggregateResult>>({});
  const [stepOrder, setStepOrder] = useState<string[]>([]);
  const [runningLabel, setRunningLabel] = useState<string | null>(null);
  const [stepStatus, setStepStatus] = useState('');

  const [analyzeTopic, setAnalyzeTopic] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStatus, setAnalyzeStatus] = useState('');
  const [analyzeResult, setAnalyzeResult] = useState<AnalyzeResult | null>(null);

  const [homepageUrl, setHomepageUrl] = useState('');
  const [postLimit, setPostLimit] = useState(5);
  const [scraping, setScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState('');
  // Keyed by homepage URL so multiple scrapes survive a session save; the
  // most recently scraped homepage is shown as "the" scrape result, keeping
  // the existing single-result display mostly unchanged.
  const [scrapeResults, setScrapeResults] = useState<Record<string, ScrapeResult>>({});
  const [lastScrapeKey, setLastScrapeKey] = useState<string | null>(null);
  const scrapeResult = lastScrapeKey ? scrapeResults[lastScrapeKey] ?? null : null;

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionName, setSessionName] = useState('');
  const [sessionStatus, setSessionStatus] = useState('');
  const [clusters, setClusters] = useState<ResearchCluster[]>([]);
  const [savingSession, setSavingSession] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const skipNextAutosave = useRef(false);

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

  const handleLoadDefaultLabels = async () => {
    setStepStatus('Loading curated source list...');
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/default-sources`);
      if (response.ok) {
        const data: Record<string, string[]> = await response.json();
        const labels = Object.keys(data);
        setDefaultLabels(labels);
        setPendingLabel(labels[0] ?? '');
        setStepStatus(`Loaded ${labels.length} curated sources. Pick one to run.`);
      } else {
        setStepStatus('Failed to load curated sources.');
      }
    } catch (err) {
      console.error(err);
      setStepStatus('Error loading curated sources.');
    }
  };

  const handleRunPendingLabel = async () => {
    if (!pendingLabel) return;
    const finishedLabel = pendingLabel;
    setRunningLabel(finishedLabel);
    setStepStatus(`Running ${finishedLabel}...`);
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/aggregate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          use_default: true,
          source_label: finishedLabel,
          filter_domain: filterDomain || null,
          persist,
          session_id: activeSessionId,
        }),
      });
      if (response.ok) {
        const data: AggregateResult = await response.json();
        setStepResults((prev) => ({ ...prev, [finishedLabel]: data }));
        setStepStatus(
          `${finishedLabel}: ${data.unique} unique URLs across ${Object.keys(data.groups).length} domains. ` +
            `Review below, then pick the next source when ready.`
        );
        // Fixed a pre-existing bug: this used to derive the next pendingLabel
        // from the stale `stepOrder` closure (captured before this render's
        // update), so it could offer the label just completed. Doing the
        // append and the pendingLabel derivation together, inside the
        // functional updater, guarantees they see the same up-to-date order.
        setStepOrder((currentOrder) => {
          const nextOrder = currentOrder.includes(finishedLabel) ? currentOrder : [...currentOrder, finishedLabel];
          const remaining = (defaultLabels ?? []).filter((l) => !nextOrder.includes(l));
          setPendingLabel(remaining[0] ?? '');
          return nextOrder;
        });
      } else {
        setStepStatus(`Failed to run ${finishedLabel}.`);
      }
    } catch (err) {
      console.error(err);
      setStepStatus(`Error running ${finishedLabel}.`);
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
  const remainingLabels = (defaultLabels ?? []).filter((l) => !stepOrder.includes(l));

  // URLs currently visible on screen, gathered from whichever panels have results,
  // used as the source set for on-command AI analysis.
  const gatheredUrls: string[] = [];
  if (result) {
    for (const urls of Object.values(result.groups)) gatheredUrls.push(...urls);
  }
  for (const stepResult of Object.values(stepResults)) {
    for (const urls of Object.values(stepResult.groups)) gatheredUrls.push(...urls);
  }
  for (const scraped of Object.values(scrapeResults)) {
    for (const post of scraped.posts) gatheredUrls.push(post.link);
  }
  const uniqueGatheredUrls = Array.from(new Set(gatheredUrls));

  const handleAnalyze = async () => {
    if (uniqueGatheredUrls.length === 0 && !analyzeTopic.trim()) {
      setAnalyzeStatus('Aggregate, run a curated step, or scrape a site first — or enter a topic.');
      return;
    }
    setAnalyzing(true);
    setAnalyzeStatus('Seeding reasoning loop and dispatching to Research Scout agent...');
    setAnalyzeResult(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urls: uniqueGatheredUrls.slice(0, 20),
          topic: analyzeTopic || null,
          reasoning_config: reasoningConfig || null,
        }),
      });
      if (response.ok) {
        const data: AnalyzeResult = await response.json();
        setAnalyzeResult(data);
        setAnalyzeStatus(
          `Task ${data.task_id} dispatched with ${data.branches.length} branch(es). ` +
            `Watch progress in the Dashboard tab's Agent Orchestrator Visualizer.`
        );
      } else {
        setAnalyzeStatus('Analysis request failed.');
      }
    } catch (err) {
      console.error(err);
      setAnalyzeStatus('Error starting analysis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleScrapeSite = async () => {
    if (!homepageUrl.trim()) {
      setScrapeStatus('Enter a homepage URL.');
      return;
    }
    setScraping(true);
    setScrapeStatus('Discovering latest posts and extracting content...');
    const homepageKey = homepageUrl.trim();
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/scrape`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          homepage_url: homepageKey,
          post_limit: postLimit,
          persist,
        }),
      });
      if (response.ok) {
        const data: ScrapeResult = await response.json();
        setScrapeResults((prev) => ({ ...prev, [homepageKey]: data }));
        setLastScrapeKey(homepageKey);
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

  const refreshSessions = async () => {
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/sessions`);
      if (response.ok) {
        setSessions(await response.json());
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    refreshSessions();
    // Auto-restore whatever session App.tsx already had active (e.g. from
    // localStorage on a page refresh) so the user doesn't have to re-pick it.
    if (activeSessionId) {
      handleLoadSession(activeSessionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyLoadedSession = (session: ResearchSession) => {
    // Loading writes state that the autosave effect below also watches;
    // skip the very next autosave tick so restoring a session doesn't
    // immediately re-PUT it right back (redundant, and briefly races the
    // load itself).
    skipNextAutosave.current = true;
    setStepResults(session.step_results as Record<string, AggregateResult>);
    setStepOrder(session.step_order);
    setResult((session.custom_result as AggregateResult | null) ?? null);
    setScrapeResults((session.scrape_results as Record<string, ScrapeResult>) ?? {});
    setLastScrapeKey(Object.keys(session.scrape_results ?? {}).slice(-1)[0] ?? null);
    setAnalyzeResult((session.analyze_result as AnalyzeResult | null) ?? null);
    setFilterDomain(session.filter_domain ?? '');
    setPersist(session.persist_flag);
    setClusters(session.clusters);
    if (session.reasoning_config && onRestoreReasoningConfig) {
      onRestoreReasoningConfig(session.reasoning_config);
    }

    const applyPendingLabel = (labels: string[]) => {
      const remaining = labels.filter((l) => !session.step_order.includes(l));
      setPendingLabel(remaining[0] ?? '');
    };
    if (defaultLabels) {
      applyPendingLabel(defaultLabels);
    } else {
      fetch(`${apiBase()}/api/v1/research/default-sources`)
        .then((res) => (res.ok ? res.json() : {}))
        .then((data: Record<string, string[]>) => {
          const labels = Object.keys(data);
          setDefaultLabels(labels);
          applyPendingLabel(labels);
        })
        .catch(() => {});
    }
  };

  const handleCreateSession = async () => {
    setSessionStatus('Creating session...');
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: sessionName.trim() || 'Untitled Session', reasoning_config: reasoningConfig || null }),
      });
      if (response.ok) {
        const session: ResearchSession = await response.json();
        onSessionChange?.(session.session_id);
        setSessionName('');
        applyLoadedSession(session);
        setSessionStatus(`Created "${session.name}".`);
        refreshSessions();
      } else {
        setSessionStatus('Failed to create session.');
      }
    } catch (err) {
      console.error(err);
      setSessionStatus('Error creating session.');
    }
  };

  const handleLoadSession = async (sessionId: string) => {
    if (!sessionId) return;
    setSessionStatus('Loading session...');
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/sessions/${sessionId}`);
      if (response.ok) {
        const session: ResearchSession = await response.json();
        onSessionChange?.(session.session_id);
        applyLoadedSession(session);
        setSessionStatus(`Loaded "${session.name}".`);
      } else {
        setSessionStatus('Failed to load session.');
      }
    } catch (err) {
      console.error(err);
      setSessionStatus('Error loading session.');
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await fetch(`${apiBase()}/api/v1/research/sessions/${sessionId}`, { method: 'DELETE' });
      if (activeSessionId === sessionId) {
        onSessionChange?.(null);
        setClusters([]);
      }
      setSessionStatus('Session deleted.');
      refreshSessions();
    } catch (err) {
      console.error(err);
      setSessionStatus('Error deleting session.');
    }
  };

  const saveSession = async (silent = false) => {
    if (!activeSessionId) return;
    if (!silent) setSavingSession(true);
    try {
      const response = await fetch(`${apiBase()}/api/v1/research/sessions/${activeSessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          custom_result: result,
          scrape_results: scrapeResults,
          analyze_result: analyzeResult,
          reasoning_config: reasoningConfig || null,
          filter_domain: filterDomain,
          persist_flag: persist,
        }),
      });
      if (response.ok) {
        setLastSavedAt(new Date().toLocaleTimeString());
        if (!silent) setSessionStatus('Session saved.');
        refreshSessions();
      } else if (!silent) {
        setSessionStatus('Failed to save session.');
      }
    } catch (err) {
      console.error(err);
      if (!silent) setSessionStatus('Error saving session.');
    } finally {
      if (!silent) setSavingSession(false);
    }
  };

  // Debounced autosave: once a session is active, changes to the custom
  // aggregate result, scrape results, or analyze result are persisted
  // automatically ~1.5s after the last change, in addition to the explicit
  // Save button. Curated-pipeline steps are already autosaved server-side
  // per-step (see handleRunPendingLabel's session_id param), so they aren't
  // in this dependency list.
  useEffect(() => {
    if (!activeSessionId) return;
    if (skipNextAutosave.current) {
      skipNextAutosave.current = false;
      return;
    }
    const timer = setTimeout(() => {
      saveSession(true);
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, scrapeResults, analyzeResult, activeSessionId]);

  return (
    <div className="space-y-6">
      <div className="glass-panel p-6 rounded-xl border border-gray-700/50">
        <h2 className="text-2xl font-bold mb-2 flex items-center gap-2">
          <FolderOpen className="w-6 h-6 text-gray-300" />
          Research Session
        </h2>
        <p className="text-sm text-gray-400 mb-4">
          Everything below — curated-pipeline steps, aggregate/scrape/analyze results, the applied
          reasoning config, and the cluster board — is saved to disk under a named session, so you
          can pause and resume across reloads or restarts.
        </p>
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            className="input-glass flex-1"
            placeholder="New session name..."
            value={sessionName}
            onChange={(e) => setSessionName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateSession()}
          />
          <button className="btn-glass px-4 py-2 flex items-center gap-1 whitespace-nowrap" onClick={handleCreateSession}>
            <Plus className="w-4 h-4" /> New Session
          </button>
          <select
            className="input-glass flex-1"
            value={activeSessionId ?? ''}
            onChange={(e) => e.target.value && handleLoadSession(e.target.value)}
          >
            <option value="">Select a saved session...</option>
            {sessions.map((s) => (
              <option key={s.session_id} value={s.session_id}>
                {s.name} ({s.step_count} steps, {s.cluster_count} clusters)
              </option>
            ))}
          </select>
          {activeSessionId && (
            <>
              <button
                className="btn-primary px-4 py-2 flex items-center gap-1 whitespace-nowrap"
                onClick={() => saveSession(false)}
                disabled={savingSession}
              >
                <Save className="w-4 h-4" /> {savingSession ? 'Saving...' : 'Save'}
              </button>
              <button
                className="btn-glass px-4 py-2 flex items-center gap-1 whitespace-nowrap border-red-500/50 text-red-400 hover:bg-red-500/10"
                onClick={() => handleDeleteSession(activeSessionId)}
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </>
          )}
        </div>
        {(sessionStatus || lastSavedAt) && (
          <p className="text-xs text-gray-500 mt-2">
            {sessionStatus} {lastSavedAt && `(last saved ${lastSavedAt})`}
          </p>
        )}
        {!activeSessionId && (
          <p className="text-xs text-amber-400/80 mt-2">
            No session active — the cluster board requires one. Everything else still works, but
            curated-pipeline step progress won't be saved to disk until you create or load a session.
          </p>
        )}
      </div>

      {reasoningConfig && (
        <div className="glass-panel p-4 rounded-xl border border-purple-500/30 flex items-center gap-3 text-sm">
          <Zap className="w-5 h-5 text-purple-400 shrink-0" />
          <span className="text-gray-300">
            Reasoning config from Circuit Builder active: {reasoningConfig.branches} branches,{' '}
            {(reasoningConfig.entanglement_strength * 100).toFixed(0)}% entanglement, depth {reasoningConfig.reasoning_depth}
            {reasoningConfig.invert ? ', inverted bias' : ''}.
          </span>
        </div>
      )}

      <div className="glass-panel p-6 rounded-xl border border-purple-500/30">
        <h2 className="text-2xl font-bold mb-2 flex items-center gap-2">
          <Zap className="w-6 h-6 text-purple-400" />
          Run AI Analysis (On Command)
        </h2>
        <p className="text-sm text-gray-400 mb-4">
          Seeds the quantum reasoning loop — using the active Circuit Builder config if you've
          applied one — then dispatches synthesis to the Research Scout agent. Runs only when you
          trigger it, never automatically. Currently gathered: {uniqueGatheredUrls.length} URL(s)
          from aggregated/scraped results above.
        </p>
        <div className="flex flex-col md:flex-row gap-4">
          <input
            type="text"
            className="input-glass flex-1"
            placeholder="Optional topic (e.g. 'recent phishing kit trends')"
            value={analyzeTopic}
            onChange={(e) => setAnalyzeTopic(e.target.value)}
          />
          <button className="btn-primary px-6 py-2 whitespace-nowrap" onClick={handleAnalyze} disabled={analyzing}>
            {analyzing ? 'Dispatching...' : 'Run AI Analysis'}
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
        <div className="flex items-center justify-between mt-4">
          <button className="btn-primary px-6 py-2" onClick={handleAggregate} disabled={loading}>
            {loading ? 'Aggregating...' : 'Aggregate'}
          </button>
          {statusMessage && <span className="text-sm text-gray-300">{statusMessage}</span>}
        </div>
      </div>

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

      <ClusterBoard
        sessionId={activeSessionId}
        clusters={clusters}
        onClustersChange={setClusters}
        availableItems={[
          ...Object.keys(cumulativeDomainLabels).map((domain) => ({ value: domain, kind: 'domain' })),
          ...uniqueGatheredUrls.map((url) => ({ value: url, kind: 'url' })),
        ]}
      />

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
