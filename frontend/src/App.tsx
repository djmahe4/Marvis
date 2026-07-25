import React, { useState } from 'react';
import QuantumCircuitVisualizer from './components/QuantumCircuitVisualizer';
import AgentOrchestratorVisualizer from './components/AgentOrchestratorVisualizer';
import LearningAnalytics from './components/LearningAnalytics';
import WikiSearch from './components/WikiSearch';
import ResearchAggregator from './components/ResearchAggregator';
import { LayoutDashboard, BookOpen, Cpu, Telescope } from 'lucide-react';

type Tab = 'dashboard' | 'wiki' | 'circuit' | 'research';

export interface ReasoningConfig {
  branches: number;
  entanglement_strength: number;
  invert: boolean;
  reasoning_depth: number;
  gate_counts: { H: number; CNOT: number; X: number };
}

// Mirrors the full-session response shape from GET /api/v1/research/sessions/{id}.
// Exported here (next to ReasoningConfig) since both ResearchAggregator and
// ClusterBoard consume it.
export interface ClusterMember {
  item_value: string;
  item_kind: string;
  note: string | null;
}

export interface ResearchCluster {
  cluster_id: string;
  name: string;
  color: string | null;
  position: number;
  members: ClusterMember[];
}

export interface ResearchSession {
  session_id: string;
  name: string;
  reasoning_config: ReasoningConfig | null;
  custom_result: unknown | null;
  scrape_results: Record<string, unknown>;
  analyze_result: unknown | null;
  filter_domain: string | null;
  persist_flag: boolean;
  step_order: string[];
  step_results: Record<string, unknown>;
  clusters: ResearchCluster[];
  created_at: string;
  updated_at: string;
}

const ACTIVE_SESSION_STORAGE_KEY = 'marvis.activeResearchSessionId';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [reasoningConfig, setReasoningConfig] = useState<ReasoningConfig | null>(null);
  // The session's full payload lives inside ResearchAggregator's own state;
  // App only tracks which session id is active, since loading a session must
  // be able to flow back up into reasoningConfig (Circuit Builder <-> Research
  // is a two-way relationship once sessions restore a saved config).
  const [activeSessionId, setActiveSessionIdState] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const setActiveSessionId = (sessionId: string | null) => {
    setActiveSessionIdState(sessionId);
    try {
      if (sessionId) {
        window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
      } else {
        window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      }
    } catch {
      /* localStorage unavailable (e.g. private browsing) -- session id is still tracked in state */
    }
  };

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 glass-panel border-r border-white/10 flex flex-col">
        <div className="p-6">
          <h1 className="text-2xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-blue-400 tracking-tight">
            NEXUS
          </h1>
          <p className="text-xs text-gray-500 uppercase tracking-widest mt-1">Control Center</p>
        </div>
        
        <nav className="flex-1 px-4 space-y-2 mt-4">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
              activeTab === 'dashboard' 
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30 shadow-[0_0_15px_rgba(168,85,247,0.15)]' 
                : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span className="font-medium">Dashboard</span>
          </button>
          
          <button
            onClick={() => setActiveTab('wiki')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
              activeTab === 'wiki' 
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.15)]' 
                : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="font-medium">Wiki & CVE</span>
          </button>

          <button
            onClick={() => setActiveTab('circuit')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
              activeTab === 'circuit' 
                ? 'bg-green-500/20 text-green-300 border border-green-500/30 shadow-[0_0_15px_rgba(34,197,94,0.15)]' 
                : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
            }`}
          >
            <Cpu className="w-5 h-5" />
            <span className="font-medium">Circuit Builder</span>
          </button>

          <button
            onClick={() => setActiveTab('research')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
              activeTab === 'research'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30 shadow-[0_0_15px_rgba(45,212,191,0.15)]'
                : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
            }`}
          >
            <Telescope className="w-5 h-5" />
            <span className="font-medium">Research</span>
          </button>
        </nav>

        <div className="p-4 m-4 rounded-xl bg-black/40 border border-white/5">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-gray-400">System Status</span>
            <span className="text-green-400 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
              Online
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-8">
        <div className="max-w-6xl mx-auto h-full space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
          {activeTab === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-96">
                <AgentOrchestratorVisualizer />
                <LearningAnalytics />
              </div>
            </>
          )}

          {activeTab === 'wiki' && (
            <WikiSearch />
          )}

          {activeTab === 'circuit' && (
            <div className="max-w-3xl">
              <QuantumCircuitVisualizer
                reasoningConfig={reasoningConfig}
                onApplyReasoningConfig={setReasoningConfig}
              />
            </div>
          )}

          {activeTab === 'research' && (
            <ResearchAggregator
              reasoningConfig={reasoningConfig}
              activeSessionId={activeSessionId}
              onSessionChange={setActiveSessionId}
              onRestoreReasoningConfig={setReasoningConfig}
            />
          )}
        </div>
      </main>
    </div>
  );
};

export default App;
