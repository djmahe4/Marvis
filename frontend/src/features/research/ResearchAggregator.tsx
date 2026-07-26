import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import type { ReasoningConfig, ResearchCluster, ResearchSession } from '../../types';
import ClusterBoard from './ClusterBoard';
import SessionBar from './panels/SessionBar';
import CuratedPipelinePanel from './panels/CuratedPipelinePanel';
import CustomAggregatePanel, { SearchSourcesPanel } from './panels/CustomAggregatePanel';
import AggregateResultView from './panels/AggregateResultView';
import ScraperPanel from './panels/ScraperPanel';
import AnalyzePanel from './panels/AnalyzePanel';
import { useCreateSession, useDeleteSession, useLoadSession, useSessions, useUpdateSession } from './hooks';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import type { AggregateResult, AnalyzeResult, ScrapeResult } from './types';

interface ResearchAggregatorProps {
  reasoningConfig?: ReasoningConfig | null;
  activeSessionId?: string | null;
  onSessionChange?: (sessionId: string | null) => void;
  onRestoreReasoningConfig?: (config: ReasoningConfig) => void;
}

// Composition/orchestration component: owns the cross-panel state that
// ClusterBoard's availableItems, AnalyzePanel's gathered-URL count, and the
// session autosave payload all need, and delegates everything else to the
// panel components under ./panels. Each panel is otherwise responsible for
// its own transient UI state and talks to the backend via react-query hooks
// (see ./hooks.ts) instead of raw fetch().
const ResearchAggregator: React.FC<ResearchAggregatorProps> = ({
  reasoningConfig,
  activeSessionId = null,
  onSessionChange,
  onRestoreReasoningConfig,
}) => {
  // Shared across the custom-aggregate and curated-pipeline/scrape panels,
  // and part of the session save payload.
  const [filterDomain, setFilterDomain] = useState('');
  const [persist, setPersist] = useState(true);

  // Results that other panels/ClusterBoard/autosave depend on.
  const [result, setResult] = useState<AggregateResult | null>(null);
  const [stepResults, setStepResults] = useState<Record<string, AggregateResult>>({});
  const [stepOrder, setStepOrder] = useState<string[]>([]);
  const [scrapeResults, setScrapeResults] = useState<Record<string, ScrapeResult>>({});
  const [lastScrapeKey, setLastScrapeKey] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] = useState<AnalyzeResult | null>(null);
  const [clusters, setClusters] = useState<ResearchCluster[]>([]);

  const [sessionStatus, setSessionStatus] = useState('');
  const [savingSession, setSavingSession] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  // Prevents restoring a session from immediately re-triggering the
  // debounced autosave below (which watches the very state that loading a
  // session writes) -- same purpose as the original skipNextAutosave ref.
  const skipNextAutosaveRef = useRef(false);

  const sessionsQuery = useSessions();
  const createSessionMutation = useCreateSession();
  const loadSessionMutation = useLoadSession();
  const deleteSessionMutation = useDeleteSession();
  const updateSessionMutation = useUpdateSession();

  const applySessionData = (session: ResearchSession) => {
    skipNextAutosaveRef.current = true;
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
  };

  const handleLoadSession = (sessionId: string) => {
    if (!sessionId) return;
    setSessionStatus('Loading session...');
    loadSessionMutation.mutate(sessionId, {
      onSuccess: (session) => {
        onSessionChange?.(session.session_id);
        applySessionData(session);
        setSessionStatus(`Loaded "${session.name}".`);
      },
      onError: (err) => {
        console.error(err);
        setSessionStatus('Failed to load session.');
      },
    });
  };

  // Auto-restore whatever session App.tsx/the route already had active
  // (e.g. from localStorage or the URL on a page refresh) so the user
  // doesn't have to re-pick it.
  useEffect(() => {
    if (activeSessionId) {
      handleLoadSession(activeSessionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateSession = (name: string) => {
    setSessionStatus('Creating session...');
    createSessionMutation.mutate(
      { name: name.trim() || 'Untitled Session', reasoningConfig: reasoningConfig || null },
      {
        onSuccess: (session) => {
          onSessionChange?.(session.session_id);
          applySessionData(session);
          setSessionStatus(`Created "${session.name}".`);
        },
        onError: (err) => {
          console.error(err);
          setSessionStatus('Failed to create session.');
        },
      }
    );
  };

  const handleDeleteSession = (sessionId: string) => {
    deleteSessionMutation.mutate(sessionId, {
      onSuccess: () => {
        if (activeSessionId === sessionId) {
          onSessionChange?.(null);
          setClusters([]);
        }
        setSessionStatus('Session deleted.');
      },
      onError: (err) => {
        console.error(err);
        setSessionStatus('Error deleting session.');
      },
    });
  };

  const handleSaveSession = () => {
    if (!activeSessionId) return;
    setSavingSession(true);
    updateSessionMutation.mutate(
      {
        sessionId: activeSessionId,
        payload: {
          custom_result: result,
          scrape_results: scrapeResults,
          analyze_result: analyzeResult,
          reasoning_config: reasoningConfig || null,
          filter_domain: filterDomain,
          persist_flag: persist,
        },
      },
      {
        onSuccess: () => {
          setLastSavedAt(new Date().toLocaleTimeString());
          setSessionStatus('Session saved.');
          setSavingSession(false);
        },
        onError: (err) => {
          console.error(err);
          setSessionStatus('Failed to save session.');
          setSavingSession(false);
        },
      }
    );
  };

  // Debounced autosave: once a session is active, changes to the custom
  // aggregate result, scrape results, or analyze result are persisted
  // automatically ~1.5s after the last change, in addition to the explicit
  // Save button. Curated-pipeline steps are already autosaved server-side
  // per-step (see CuratedPipelinePanel's session_id param on aggregate),
  // so they aren't in this dependency list. useMemo keeps the identity of
  // the debounced value stable across unrelated re-renders (e.g. typing in
  // the domain filter) so the debounce timer doesn't keep resetting.
  const autosavePayload = useMemo(
    () => ({ result, scrapeResults, analyzeResult }),
    [result, scrapeResults, analyzeResult]
  );
  const debouncedAutosavePayload = useDebouncedValue(autosavePayload, 1500);

  useEffect(() => {
    if (!activeSessionId) return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    updateSessionMutation.mutate(
      {
        sessionId: activeSessionId,
        payload: {
          custom_result: debouncedAutosavePayload.result,
          scrape_results: debouncedAutosavePayload.scrapeResults,
          analyze_result: debouncedAutosavePayload.analyzeResult,
          reasoning_config: reasoningConfig || null,
          filter_domain: filterDomain,
          persist_flag: persist,
        },
      },
      { onSuccess: () => setLastSavedAt(new Date().toLocaleTimeString()) }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedAutosavePayload, activeSessionId]);

  // Domains gathered across curated-pipeline steps, used as ClusterBoard's
  // available "domain" items (cross-referencing display itself lives in
  // CuratedPipelinePanel).
  const cumulativeDomainLabels: Record<string, string[]> = {};
  for (const stepResult of Object.values(stepResults)) {
    for (const domain of Object.keys(stepResult.groups)) {
      if (!cumulativeDomainLabels[domain]) cumulativeDomainLabels[domain] = [];
    }
  }

  // URLs currently visible on screen, gathered from whichever panels have
  // results, used as the source set for on-command AI analysis.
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

  return (
    <div className="space-y-6">
      <SessionBar
        sessions={sessionsQuery.data ?? []}
        activeSessionId={activeSessionId}
        onCreateSession={handleCreateSession}
        onSelectSession={handleLoadSession}
        onSaveSession={handleSaveSession}
        onDeleteSession={handleDeleteSession}
        savingSession={savingSession}
        sessionStatus={sessionStatus}
        lastSavedAt={lastSavedAt}
      />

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

      <AnalyzePanel
        reasoningConfig={reasoningConfig}
        gatheredUrls={uniqueGatheredUrls}
        analyzeResult={analyzeResult}
        onAnalyzeResultChange={setAnalyzeResult}
      />

      <CustomAggregatePanel
        filterDomain={filterDomain}
        onFilterDomainChange={setFilterDomain}
        persist={persist}
        onPersistChange={setPersist}
        onResultChange={setResult}
      />

      <CuratedPipelinePanel
        filterDomain={filterDomain}
        persist={persist}
        activeSessionId={activeSessionId}
        stepResults={stepResults}
        onStepResultsChange={setStepResults}
        stepOrder={stepOrder}
        onStepOrderChange={setStepOrder}
      />

      <ClusterBoard
        sessionId={activeSessionId}
        clusters={clusters}
        onClustersChange={setClusters}
        availableItems={[
          ...Object.keys(cumulativeDomainLabels).map((domain) => ({ value: domain, kind: 'domain' })),
          ...uniqueGatheredUrls.map((url) => ({ value: url, kind: 'url' })),
        ]}
      />

      {result && <AggregateResultView result={result} />}

      <ScraperPanel
        persist={persist}
        scrapeResults={scrapeResults}
        onScrapeResultsChange={setScrapeResults}
        lastScrapeKey={lastScrapeKey}
        onLastScrapeKeyChange={setLastScrapeKey}
      />

      <SearchSourcesPanel />
    </div>
  );
};

export default ResearchAggregator;
