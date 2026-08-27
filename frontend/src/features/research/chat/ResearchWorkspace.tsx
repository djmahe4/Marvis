import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Save, FolderPlus, Zap, GitBranch, FileText } from 'lucide-react';
import { FloatingActionBar, StatusPill, type FloatingAction } from '../../../ui';
import { UnifiedChatInterface } from '../../chat/UnifiedChatInterface';
import LibrarySidebar from './LibrarySidebar';
import SearchTray from './SearchTray';
import SourcesDrawer from './SourcesDrawer';
import ContentDrawer from './ContentDrawer';
import ToolsMenu from './ToolsMenu';
import SaveEntryDialog from './SaveEntryDialog';
import { useQueryClient } from '@tanstack/react-query';
import { request } from '../../../lib/api';
import { queryKeys } from '../../../lib/queryKeys';
import { useChatTurns, useSendChatMessage, useSaveResearchEntry } from './hooks';
import {
  useCreateSession,
  useDeleteSession,
  useLoadSession,
  useUpdateSession,
} from '../hooks';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';
import type { AggregateResult, AnalyzeResult, ScrapeResult } from '../types';
import type { ChatTurn } from './types';
import type { ReasoningConfig, ResearchCluster, ResearchSession } from '../../../types';

interface ResearchWorkspaceProps {
  reasoningConfig?: ReasoningConfig | null;
  activeSessionId?: string | null;
  onSessionChange?: (sessionId: string | null) => void;
  onRestoreReasoningConfig?: (config: ReasoningConfig) => void;
}

/** Chat-first research notebook: chat is the main stage, everything else
 * (sources, content loading, chaos/quantum tools, cluster board) is
 * progressive disclosure via drawers/dropdowns. Replaces ResearchAggregator
 * as the render target of ResearchWorkspaceRoute. */
export const ResearchWorkspace: React.FC<ResearchWorkspaceProps> = ({
  reasoningConfig,
  activeSessionId = null,
  onSessionChange,
  onRestoreReasoningConfig,
}) => {
  // -- Gather/analyze/cluster state, moved verbatim from ResearchAggregator --
  const [filterDomain, setFilterDomain] = useState('');
  const [persist, setPersist] = useState(true);
  const [result, setResult] = useState<AggregateResult | null>(null);
  const [stepResults, setStepResults] = useState<Record<string, AggregateResult>>({});
  const [stepOrder, setStepOrder] = useState<string[]>([]);
  const [scrapeResults, setScrapeResults] = useState<Record<string, ScrapeResult>>({});
  const [lastScrapeKey, setLastScrapeKey] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] = useState<AnalyzeResult | null>(null);
  const [clusters, setClusters] = useState<ResearchCluster[]>([]);
  const skipNextAutosaveRef = useRef(false);

  // -- Workspace UI state --
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [contentOpen, setContentOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [trayPinned, setTrayPinned] = useState(false);
  const [selectedTurnIds, setSelectedTurnIds] = useState<Set<string>>(new Set());

  const queryClient = useQueryClient();
  const createSessionMutation = useCreateSession();
  const loadSessionMutation = useLoadSession();
  const deleteSessionMutation = useDeleteSession();
  const updateSessionMutation = useUpdateSession();

  const chatQuery = useChatTurns(activeSessionId);
  const sendChatMutation = useSendChatMessage(activeSessionId);
  const saveEntryMutation = useSaveResearchEntry(activeSessionId);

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
    loadSessionMutation.mutate(sessionId, {
      onSuccess: (session) => {
        onSessionChange?.(session.session_id);
        applySessionData(session);
      },
    });
  };

  useEffect(() => {
    if (activeSessionId) handleLoadSession(activeSessionId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNewResearch = () => {
    createSessionMutation.mutate(
      { name: `Research ${new Date().toLocaleString()}`, reasoningConfig: reasoningConfig || null },
      {
        onSuccess: (session) => {
          onSessionChange?.(session.session_id);
          applySessionData(session);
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
    updateSessionMutation.mutate({
      sessionId: activeSessionId,
      payload: {
        custom_result: debouncedAutosavePayload.result,
        scrape_results: debouncedAutosavePayload.scrapeResults,
        analyze_result: debouncedAutosavePayload.analyzeResult,
        reasoning_config: reasoningConfig || null,
        filter_domain: filterDomain,
        persist_flag: persist,
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedAutosavePayload, activeSessionId]);

  const gatheredUrls = useMemo(() => {
    const urls: string[] = [];
    if (result) for (const u of Object.values(result.groups)) urls.push(...u);
    for (const step of Object.values(stepResults)) for (const u of Object.values(step.groups)) urls.push(...u);
    for (const scraped of Object.values(scrapeResults)) for (const post of scraped.posts) urls.push(post.link);
    return Array.from(new Set(urls));
  }, [result, stepResults, scrapeResults]);

  const cumulativeDomains = useMemo(() => {
    const domains: Record<string, string[]> = {};
    for (const step of Object.values(stepResults)) {
      for (const domain of Object.keys(step.groups)) if (!domains[domain]) domains[domain] = [];
    }
    return domains;
  }, [stepResults]);

  const handleSend = (message: string, useSearch: boolean) => {
    const safeReasoning = reasoningConfig || null;
    if (!activeSessionId) {
      createSessionMutation.mutate(
        { name: message.slice(0, 40) || 'New Research', reasoningConfig: safeReasoning },
        {
          onSuccess: (newSession) => {
            applySessionData(newSession);
            onSessionChange?.(newSession.session_id);
            if (useSearch) {
              setTrayOpen(true);
            }
            request<ChatTurn>(`/api/v1/research/sessions/${newSession.session_id}/chat`, {
              method: 'POST',
              body: {
                message,
                use_search: useSearch,
                reasoning_config: safeReasoning,
              },
            })
              .then((turn) => {
                queryClient.invalidateQueries({ queryKey: queryKeys.research.chat(newSession.session_id) });
                if (turn?.meta) setTrayOpen(true);
              })
              .catch((err) => console.error('Failed to send first chat message in new session:', err));
          },
        }
      );
      return;
    }
    if (useSearch) {
      setTrayOpen(true);
    }
    sendChatMutation.mutate(
      { message, useSearch, reasoningConfig: safeReasoning },
      {
        onSuccess: (turn) => {
          if (turn.meta) setTrayOpen(true);
        },
      }
    );
  };

  const toggleTurnSelection = (turnId: string) => {
    setSelectedTurnIds((prev) => {
      const next = new Set(prev);
      if (next.has(turnId)) next.delete(turnId);
      else next.add(turnId);
      return next;
    });
  };

  const lastAssistantMeta = useMemo(() => {
    const turns = chatQuery.data ?? [];
    for (let i = turns.length - 1; i >= 0; i--) {
      if (turns[i].meta) return turns[i].meta;
    }
    return null;
  }, [chatQuery.data]);

  const handleExport = () => {
    const turns = chatQuery.data ?? [];
    const text = turns.map((t) => `[${t.role}] ${t.content}`).join('\n\n');
    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `research-${activeSessionId ?? 'session'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const floatingActions: FloatingAction[] = [
    { label: 'Save Entry', icon: Save, onClick: () => setSaveDialogOpen(true), disabled: !activeSessionId },
    { label: 'Add Source', icon: FolderPlus, onClick: () => setSourcesOpen(true) },
    { label: 'Load Blog', icon: GitBranch, onClick: () => setContentOpen(true) },
    { label: 'Export', icon: FileText, onClick: handleExport, disabled: !activeSessionId },
  ];

  const gatherProps = {
    filterDomain,
    onFilterDomainChange: setFilterDomain,
    persist,
    onPersistChange: setPersist,
    result,
    onResultChange: setResult,
    activeSessionId,
    stepResults,
    onStepResultsChange: setStepResults,
    stepOrder,
    onStepOrderChange: setStepOrder,
    scrapeResults,
    onScrapeResultsChange: setScrapeResults,
    lastScrapeKey,
    onLastScrapeKeyChange: setLastScrapeKey,
  };

  return (
    <div className="flex h-[calc(100vh-6rem)] min-h-0 -m-6">
      <LibrarySidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
        activeSessionId={activeSessionId}
        onSelectSession={handleLoadSession}
        onCreateSession={handleNewResearch}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="flex items-center justify-between px-6 py-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold text-gray-200">Marvis Research</h1>
            <button onClick={handleNewResearch} className="btn-glass px-3 py-1.5 text-xs">
              New Research
            </button>
            {activeSessionId && deleteSessionMutation && (
              <button
                onClick={() => deleteSessionMutation.mutate(activeSessionId, { onSuccess: () => onSessionChange?.(null) })}
                className="text-xs text-red-400/70 hover:text-red-300"
              >
                Delete session
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 relative">
            {reasoningConfig && (
              <span className="text-xs text-purple-400 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" /> chaos temp active
              </span>
            )}
            <div className="relative">
              <StatusPill
                active={sendChatMutation.isPending}
                label={sendChatMutation.isPending ? 'Search running…' : 'Search idle'}
                onClick={() => setTrayOpen((v) => !v)}
              />
              {(trayOpen || trayPinned) && (
                <SearchTray
                  meta={lastAssistantMeta}
                  pinned={trayPinned}
                  onTogglePin={() => setTrayPinned((v) => !v)}
                  onDismiss={() => {
                    setTrayOpen(false);
                    setTrayPinned(false);
                  }}
                />
              )}
            </div>
            <ToolsMenu
              reasoningConfig={reasoningConfig}
              gatheredUrls={gatheredUrls}
              analyzeResult={analyzeResult}
              onAnalyzeResultChange={setAnalyzeResult}
              activeSessionId={activeSessionId}
              clusters={clusters}
              onClustersChange={setClusters}
              availableItems={[
                ...Object.keys(cumulativeDomains).map((v) => ({ value: v, kind: 'domain' })),
                ...gatheredUrls.map((v) => ({ value: v, kind: 'url' })),
              ]}
              onExport={handleExport}
            />
          </div>
        </header>

        <div className="flex-1 min-h-0 px-6 py-2">
          <UnifiedChatInterface
            turns={activeSessionId ? (chatQuery.data ?? []) : []}
            isLoading={activeSessionId ? chatQuery.isLoading : false}
            sending={activeSessionId ? sendChatMutation.isPending : createSessionMutation.isPending}
            activeSessionId={activeSessionId}
            reasoningConfig={reasoningConfig}
            selectedTurnIds={selectedTurnIds}
            onToggleSelect={toggleTurnSelection}
            onSend={handleSend}
            onNewSession={handleNewResearch}
          />
        </div>
      </div>

      <FloatingActionBar actions={floatingActions} />

      <SourcesDrawer open={sourcesOpen} onClose={() => setSourcesOpen(false)} gatherProps={gatherProps} />
      <ContentDrawer
        open={contentOpen}
        onClose={() => setContentOpen(false)}
        persist={persist}
        scrapeResults={scrapeResults}
        onScrapeResultsChange={setScrapeResults}
        lastScrapeKey={lastScrapeKey}
        onLastScrapeKeyChange={setLastScrapeKey}
      />
      <SaveEntryDialog
        open={saveDialogOpen}
        onClose={() => setSaveDialogOpen(false)}
        selectedCount={selectedTurnIds.size}
        saving={saveEntryMutation.isPending}
        onSave={({ title, folder, tags }) => {
          saveEntryMutation.mutate(
            { title, folder, tags, turnIds: Array.from(selectedTurnIds) },
            {
              onSuccess: () => {
                setSaveDialogOpen(false);
                setSelectedTurnIds(new Set());
              },
            }
          );
        }}
      />
    </div>
  );
};

export default ResearchWorkspace;
