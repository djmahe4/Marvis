import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import type { ReasoningConfig, ResearchCluster, ResearchSession } from '../../types';
import ClusterBoard from './ClusterBoard';
import SessionBar from './panels/SessionBar';
import AnalyzePanel from './panels/AnalyzePanel';
import ReasoningFlowPanel from './panels/ReasoningFlowPanel';
import WikiPanel from './panels/WikiPanel';
import GatherSection from './panels/GatherSection';
import { useCreateSession, useDeleteSession, useLoadSession, useSessions, useUpdateSession } from './hooks';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import type { AggregateResult, AnalyzeResult, ScrapeResult } from './types';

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
  const [filterDomain, setFilterDomain] = useState('');
  const [persist, setPersist] = useState(true);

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

  const cumulativeDomainLabels: Record<string, string[]> = {};
  for (const stepResult of Object.values(stepResults)) {
    for (const domain of Object.keys(stepResult.groups)) {
      if (!cumulativeDomainLabels[domain]) cumulativeDomainLabels[domain] = [];
    }
  }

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
        <div className="glass-panel p-4 rounded-xl border border-purple-500/30 flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-3">
            <Zap className="w-5 h-5 text-purple-400 shrink-0" />
            <div>
              <p className="text-gray-200 font-medium">Quantum Circuit Config Active</p>
              <p className="text-gray-400 text-xs mt-0.5">
                {reasoningConfig.branches} branches
                {' · '}{(reasoningConfig.entanglement_strength * 100).toFixed(0)}% entanglement
                {' · '}depth {reasoningConfig.reasoning_depth}
                {reasoningConfig.invert ? ' · inverted bias' : ''}
                {reasoningConfig.gate_counts && (
                  <>{' · '}{reasoningConfig.gate_counts.H ?? 0}H {reasoningConfig.gate_counts.CNOT ?? 0}CNOT {reasoningConfig.gate_counts.X ?? 0}X gates</>
                )}
              </p>
            </div>
          </div>
          <a
            href="/circuits"
            className="text-xs text-purple-400 hover:text-purple-300 whitespace-nowrap underline decoration-dotted shrink-0"
          >
            Edit circuit →
          </a>
        </div>
      )}

      <AnalyzePanel
        reasoningConfig={reasoningConfig}
        gatheredUrls={uniqueGatheredUrls}
        analyzeResult={analyzeResult}
        onAnalyzeResultChange={setAnalyzeResult}
      />

      {analyzeResult && <ReasoningFlowPanel analyzeResult={analyzeResult} />}

      <WikiPanel />

      <GatherSection
        filterDomain={filterDomain}
        onFilterDomainChange={setFilterDomain}
        persist={persist}
        onPersistChange={setPersist}
        result={result}
        onResultChange={setResult}
        activeSessionId={activeSessionId}
        stepResults={stepResults}
        onStepResultsChange={setStepResults}
        stepOrder={stepOrder}
        onStepOrderChange={setStepOrder}
        scrapeResults={scrapeResults}
        onScrapeResultsChange={setScrapeResults}
        lastScrapeKey={lastScrapeKey}
        onLastScrapeKeyChange={setLastScrapeKey}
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
    </div>
  );
};

export default ResearchAggregator;

