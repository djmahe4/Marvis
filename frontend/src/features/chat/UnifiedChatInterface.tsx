import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Send,
  Search,
  Sparkles,
  Atom,
  ShieldAlert,
  CheckSquare,
  Brain,
  Heart,
  BookOpen,
  Code2,
  X,
  ChevronDown,
  ChevronRight,
  Layers,
  Zap,
} from 'lucide-react';
import { Badge, Markdown, Spinner, EmptyState } from '../../ui';
import { VoiceController } from './VoiceController';
import {
  RagContextInspector,
  ReaderJobStatusWidget,
  QuestionBankWidget,
  EbbinghausWidget,
  EisenhowerWidget,
  GroundingWidget,
} from './widgets';
import { QuantumBlochSphere } from '../simulations/QuantumBlochSphere';
import { DFIRAttackGraph } from '../simulations/DFIRAttackGraph';
import { LiveSandbox } from '../sandbox/LiveSandbox';
import type { ChatTurn, ChatTurnMeta } from '../research/chat/types';
import type { ReasoningConfig } from '../../types';

export type ActiveLauncherTool =
  | 'bloch'
  | 'dfir'
  | 'eisenhower'
  | 'ebbinghaus'
  | 'grounding'
  | 'reader'
  | 'sandbox'
  | null;

export interface UnifiedChatInterfaceProps {
  turns?: ChatTurn[];
  isLoading?: boolean;
  sending?: boolean;
  activeSessionId?: string | null;
  reasoningConfig?: ReasoningConfig | null;
  selectedTurnIds?: Set<string>;
  onToggleSelect?: (turnId: string) => void;
  onSend?: (message: string, useSearch: boolean) => void;
  onNewSession?: () => void;
  className?: string;
  headerTitle?: string;
}

export const UnifiedChatInterface: React.FC<UnifiedChatInterfaceProps> = ({
  turns = [],
  isLoading = false,
  sending = false,
  activeSessionId: _activeSessionId,
  reasoningConfig = null,
  selectedTurnIds = new Set(),
  onToggleSelect,
  onSend,
  onNewSession: _onNewSession,
  className = '',
  headerTitle = 'Marvis Dynamic Research & Companion Hub',
}) => {
  const [inputText, setInputText] = useState('');
  const [useSearch, setUseSearch] = useState(true);
  const [activeTool, setActiveTool] = useState<ActiveLauncherTool>(null);
  const [selectedTurnDetail, setSelectedTurnDetail] = useState<{ [turnId: string]: boolean }>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll on new turns
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length]);

  const handleSend = () => {
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;
    if (onSend) {
      onSend(trimmed, useSearch);
    }
    setInputText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTranscript = (transcript: string) => {
    setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
  };

  const toggleTurnDetail = (turnId: string) => {
    setSelectedTurnDetail((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  // Get last assistant message text for TTS
  const lastAssistantText = useMemo(() => {
    for (let i = turns.length - 1; i >= 0; i--) {
      if (turns[i].role === 'assistant') {
        return turns[i].content;
      }
    }
    return '';
  }, [turns]);

  const renderInlineWidgets = (meta: ChatTurnMeta) => {
    const hasBloch = meta.bloch_theta !== undefined || meta.bloch_phi !== undefined || meta.quantum_bloch;
    const hasDfir = meta.dfir_nodes !== undefined || meta.dfir_graph;
    const hasSandbox = meta.sandbox_code !== undefined || meta.sandbox_lang !== undefined;

    return (
      <div className="space-y-3 w-full mt-2">
        {meta.context_transparency && meta.context_transparency.length > 0 && (
          <RagContextInspector chunks={meta.context_transparency} />
        )}

        {meta.reader_job_id && (
          <ReaderJobStatusWidget jobId={meta.reader_job_id} />
        )}

        {meta.question && (
          <QuestionBankWidget problem={meta.question} />
        )}

        {meta.review_deck && (
          <EbbinghausWidget deck={meta.review_deck} />
        )}

        {meta.priorities && (
          <EisenhowerWidget tasks={meta.priorities} />
        )}

        {meta.grounding_technique && (
          <GroundingWidget technique={meta.grounding_technique} />
        )}

        {hasBloch && (
          <div className="rounded-xl overflow-hidden border border-cyan-500/30">
            <QuantumBlochSphere initialTheta={meta.bloch_theta} initialPhi={meta.bloch_phi} />
          </div>
        )}

        {hasDfir && (
          <div className="rounded-xl overflow-hidden border border-rose-500/30">
            <DFIRAttackGraph initialNodes={meta.dfir_nodes} />
          </div>
        )}

        {hasSandbox && (
          <div className="rounded-xl overflow-hidden border border-emerald-500/30">
            <LiveSandbox initialCode={meta.sandbox_code} language={meta.sandbox_lang} />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`flex flex-col h-full min-h-0 bg-gray-950/80 rounded-xl border border-white/10 ${className}`}>
      {/* Quick Action Tool Launchers Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-slate-900/60 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            {headerTitle}
          </span>
          {reasoningConfig && (
            <Badge color="purple" className="flex items-center gap-1">
              <Zap className="w-2.5 h-2.5" /> reasoning mode
            </Badge>
          )}
        </div>

        {/* Header Quick Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setActiveTool((prev) => (prev === 'bloch' ? null : 'bloch'))}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1.5 ${
              activeTool === 'bloch'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-sm shadow-cyan-500/20'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-cyan-300'
            }`}
            title="Launch 3D Quantum Bloch Sphere Visualizer"
          >
            <Atom className="w-3.5 h-3.5 text-cyan-400" />
            <span>Bloch Sphere</span>
          </button>

          <button
            onClick={() => setActiveTool((prev) => (prev === 'dfir' ? null : 'dfir'))}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1.5 ${
              activeTool === 'dfir'
                ? 'bg-rose-500/20 border-rose-400 text-rose-200 shadow-sm shadow-rose-500/20'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-rose-300'
            }`}
            title="Launch 3D DFIR Forensics Attack Graph"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>DFIR Forensics</span>
          </button>

          <button
            onClick={() => setActiveTool((prev) => (prev === 'eisenhower' ? null : 'eisenhower'))}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1.5 ${
              activeTool === 'eisenhower'
                ? 'bg-blue-500/20 border-blue-400 text-blue-200 shadow-sm shadow-blue-500/20'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-blue-300'
            }`}
            title="Open Eisenhower Priority Matrix"
          >
            <CheckSquare className="w-3.5 h-3.5 text-blue-400" />
            <span>Eisenhower</span>
          </button>

          <button
            onClick={() => setActiveTool((prev) => (prev === 'ebbinghaus' ? null : 'ebbinghaus'))}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1.5 ${
              activeTool === 'ebbinghaus'
                ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-sm shadow-amber-500/20'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-amber-300'
            }`}
            title="Open Spaced Repetition (Ebbinghaus) Deck"
          >
            <Brain className="w-3.5 h-3.5 text-amber-400" />
            <span>Spaced Repetition</span>
          </button>

          <button
            onClick={() => setActiveTool((prev) => (prev === 'grounding' ? null : 'grounding'))}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1.5 ${
              activeTool === 'grounding'
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-sm shadow-emerald-500/20'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-emerald-300'
            }`}
            title="Open Cognitive Grounding Exercise"
          >
            <Heart className="w-3.5 h-3.5 text-emerald-400" />
            <span>Grounding</span>
          </button>

          <button
            onClick={() => setActiveTool((prev) => (prev === 'reader' ? null : 'reader'))}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1.5 ${
              activeTool === 'reader'
                ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200 shadow-sm shadow-indigo-500/20'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-indigo-300'
            }`}
            title="Deploy Automated Blog Reader"
          >
            <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
            <span>Blog Reader</span>
          </button>

          <button
            onClick={() => setActiveTool((prev) => (prev === 'sandbox' ? null : 'sandbox'))}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1.5 ${
              activeTool === 'sandbox'
                ? 'bg-purple-500/20 border-purple-400 text-purple-200 shadow-sm shadow-purple-500/20'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-purple-300'
            }`}
            title="Open Live Code & Simulation Sandbox"
          >
            <Code2 className="w-3.5 h-3.5 text-purple-400" />
            <span>Live Sandbox</span>
          </button>
        </div>
      </header>

      {/* Active Quick Tool Drawer / Modal View */}
      {activeTool && (
        <div className="border-b border-white/10 bg-slate-900/90 p-4 max-h-[520px] overflow-y-auto relative animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
            <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              Active Workspace Tool: {activeTool.toUpperCase()}
            </span>
            <button
              onClick={() => setActiveTool(null)}
              className="p-1 rounded text-gray-400 hover:text-gray-200 hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {activeTool === 'bloch' && <QuantumBlochSphere />}
          {activeTool === 'dfir' && <DFIRAttackGraph />}
          {activeTool === 'eisenhower' && <EisenhowerWidget />}
          {activeTool === 'ebbinghaus' && <EbbinghausWidget />}
          {activeTool === 'grounding' && <GroundingWidget />}
          {activeTool === 'reader' && <ReaderJobStatusWidget />}
          {activeTool === 'sandbox' && <LiveSandbox />}
        </div>
      )}

      {/* Chat Messages Stage */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
        {isLoading && <Spinner label="Loading conversation..." />}

        {!isLoading && turns.length === 0 && (
          <EmptyState
            icon={<Sparkles className="w-10 h-10 text-purple-400/60" />}
            message="Welcome to the Unified Intelligence Workspace. Ask questions, explore quantum mechanics, or activate any tool."
            action={
              <div className="flex flex-wrap gap-2 mt-4 max-w-lg justify-center">
                {[
                  'Explain Quantum Superposition with Bloch Sphere coordinates',
                  'Simulate a lateral movement cyber attack on our network',
                  'Organize my daily research tasks into an Eisenhower matrix',
                  'Create spaced repetition flashcards for quantum computing',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => {
                      if (onSend) onSend(prompt, true);
                    }}
                    className="btn-glass text-left px-3.5 py-2 text-xs flex items-center gap-2 hover:border-purple-500/40"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            }
          />
        )}

        {turns.map((turn) => {
          const isUser = turn.role === 'user';
          const meta = turn.meta;
          const isSelected = selectedTurnIds.has(turn.turn_id);
          const showDetail = !!selectedTurnDetail[turn.turn_id];

          return (
            <div key={turn.turn_id} className={`flex ${isUser ? 'justify-end' : 'justify-start'} w-full`}>
              <div className={`max-w-3xl ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1.5 w-full`}>
                <div
                  className={`rounded-2xl px-4 py-3 text-sm shadow-sm ${
                    isUser
                      ? 'bg-purple-600/30 border border-purple-500/30 text-gray-100'
                      : 'glass-panel border-white/10 text-gray-200 w-full'
                  }`}
                >
                  <Markdown text={turn.content} />

                  {/* Inline Widgets */}
                  {meta && renderInlineWidgets(meta)}
                </div>

                {/* Message Meta & Action Strip */}
                <div className="flex items-center gap-2 px-1 text-[11px] text-gray-500">
                  {onToggleSelect && (
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(turn.turn_id)}
                        className="accent-purple-500 rounded"
                      />
                      <span>select</span>
                    </label>
                  )}
                  <span>{new Date(turn.created_at).toLocaleTimeString()}</span>

                  {meta && (
                    <button
                      onClick={() => toggleTurnDetail(turn.turn_id)}
                      className="flex items-center gap-1 text-purple-400 hover:text-purple-300 ml-2"
                    >
                      {showDetail ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                      Execution Details
                    </button>
                  )}
                </div>

                {/* Transparency / Execution Details Panel */}
                {meta && showDetail && (
                  <div className="glass-panel rounded-lg border border-purple-500/20 p-3 text-xs space-y-2 w-full mt-1">
                    {meta.dork_queries && meta.dork_queries.length > 0 && (
                      <div>
                        <p className="text-gray-400 mb-1 flex items-center gap-1">
                          <Search className="w-3 h-3" /> Dork Queries Generated
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {meta.dork_queries.map((q, i) => (
                            <Badge key={i} color="purple">
                              {q}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {meta.executed_queries && meta.executed_queries.length > 0 && (
                      <div>
                        <p className="text-gray-400 mb-1">Search Engine Queries</p>
                        <div className="flex flex-wrap gap-1">
                          {meta.executed_queries.map((q, i) => (
                            <Badge key={i} color="blue">
                              {q}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {meta.citations && meta.citations.length > 0 && (
                      <div>
                        <p className="text-gray-400 mb-1">Citations</p>
                        <ul className="space-y-1">
                          {meta.citations.map((c, i) => (
                            <li key={i}>
                              <a href={c.uri} target="_blank" rel="noreferrer" className="text-teal-400 hover:underline">
                                {c.title || c.domain}
                              </a>
                              <span className="text-gray-600"> · {c.domain}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-gray-500 pt-1 border-t border-white/5">
                      {meta.model && (
                        <span className="flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          {meta.model}
                        </span>
                      )}
                      {typeof meta.temperature === 'number' && <span>temp {meta.temperature.toFixed(2)}</span>}
                      {meta.usage && <span>{meta.usage.total.toLocaleString()} tokens</span>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && <Spinner label="Generating response and reasoning..." />}
        <div ref={bottomRef} />
      </div>

      {/* Input Composer & Embedded VoiceController */}
      <div className="p-3 border-t border-white/10 bg-slate-900/70 backdrop-blur rounded-b-xl">
        {/* Voice Controller Bar */}
        <div className="mb-2">
          <VoiceController onTranscript={handleTranscript} textToSpeak={lastAssistantText} />
        </div>

        {/* Input Textarea & Action Bar */}
        <div className="flex items-end gap-2 bg-gray-900/90 border border-white/10 rounded-xl p-2 focus-within:border-purple-500/50 transition-colors">
          <textarea
            ref={textareaRef}
            rows={1}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a query, prompt, or speak using voice..."
            disabled={sending}
            className="flex-1 bg-transparent text-sm text-gray-100 placeholder-gray-500 resize-none outline-none max-h-40 min-h-[36px] py-1 px-1"
          />

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setUseSearch((v) => !v)}
              className={`p-2 rounded-lg border text-xs transition-colors flex items-center gap-1 ${
                useSearch
                  ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                  : 'bg-white/5 border-white/10 text-gray-500'
              }`}
              title={useSearch ? 'Grounded Search Enabled' : 'Direct LLM (No Search)'}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{useSearch ? 'Search on' : 'Direct'}</span>
            </button>

            <button
              type="button"
              onClick={handleSend}
              disabled={!inputText.trim() || sending}
              className="p-2 rounded-lg bg-purple-600 text-white hover:bg-purple-500 disabled:opacity-40 disabled:hover:bg-purple-600 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UnifiedChatInterface;
