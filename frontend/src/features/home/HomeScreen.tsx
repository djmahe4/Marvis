// frontend/src/features/home/HomeScreen.tsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, PauseCircle, Brain, ArrowRight, Telescope, Cpu } from 'lucide-react';
import { useCircuits } from '../circuits/hooks';
import { useSessions } from '../research/hooks';
import QuantumPrimerDemo from './QuantumPrimerDemo';

const USP_CARDS = [
  {
    icon: Eye,
    title: 'Visible Reasoning',
    body: 'Watch every branch & confidence score live',
    color: 'text-purple-400',
    border: 'border-purple-500/30',
  },
  {
    icon: PauseCircle,
    title: 'Human in the Loop',
    body: 'Pause at MEASURE gates, edit hypotheses, collapse',
    color: 'text-amber-400',
    border: 'border-amber-500/30',
  },
  {
    icon: Brain,
    title: 'Local Brain Export',
    body: 'Every run exports as Markdown',
    color: 'text-teal-400',
    border: 'border-teal-500/30',
  },
];

export const HomeScreen: React.FC = () => {
  const navigate = useNavigate();
  const { data: circuits } = useCircuits();
  const { data: sessions } = useSessions();
  const recentSessions = (sessions ?? []).slice(0, 3);

  return (
    <div className="space-y-10">
      {/* Hero */}
      <div className="space-y-4">
        <h1 className="text-4xl font-black tracking-tight text-white">
          Watch your AI think.<br />
          <span className="text-purple-400">Keep what it learned.</span>
        </h1>
        <p className="text-gray-400 text-lg max-w-xl">
          Marvis runs multi-agent quantum reasoning loops you can see, pause, and edit in real-time — then exports every session as your personal research brain.
        </p>
        <div className="flex gap-3 flex-wrap">
          <button
            className="btn-primary px-6 py-3 text-base font-semibold flex items-center gap-2"
            onClick={() => navigate('/research')}
          >
            <Telescope className="w-5 h-5" />
            Start Research
          </button>
          <button
            className="btn-glass px-6 py-3 text-base border-purple-500/40 text-purple-300 flex items-center gap-2"
            onClick={() => navigate('/circuits')}
          >
            <Cpu className="w-5 h-5" />
            Build a Circuit
          </button>
        </div>
      </div>

      {/* USP grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {USP_CARDS.map((card) => (
          <div key={card.title} className={`glass-panel p-5 rounded-xl border ${card.border} space-y-3`}>
            <card.icon className={`w-7 h-7 ${card.color}`} />
            <h3 className="font-bold text-white">{card.title}</h3>
            <p className="text-sm text-gray-400">{card.body}</p>
          </div>
        ))}
      </div>

      {/* Recent sessions */}
      {recentSessions.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-200">Recent Research Sessions</h2>
          <div className="space-y-2">
            {recentSessions.map((s) => (
              <button
                key={s.session_id}
                className="w-full glass-panel px-4 py-3 rounded-lg border border-white/10 hover:border-purple-500/30 transition-colors flex items-center justify-between text-left"
                onClick={() => navigate(`/research/${s.session_id}`)}
              >
                <div>
                  <div className="font-medium text-gray-200 text-sm">{s.name}</div>
                  <div className="text-[11px] text-gray-500 font-mono mt-0.5">
                    {new Date(s.updated_at).toLocaleDateString()}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-500 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Zero-circuit nudge */}
      {(circuits?.length ?? 0) === 0 && (
        <div className="glass-panel p-5 rounded-xl border border-teal-500/20 flex items-center gap-4">
          <Cpu className="w-8 h-8 text-teal-400 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold text-white">No circuits yet</p>
            <p className="text-sm text-gray-400">
              Build your first circuit to wire personas into reasoning lanes — then watch the AI think in real-time.
            </p>
          </div>
          <button
            className="btn-glass px-4 py-2 text-sm border-teal-500/40 text-teal-300 shrink-0"
            onClick={() => navigate('/circuits')}
          >
            Build Circuit
          </button>
        </div>
      )}

      {/* Interactive primer */}
      <QuantumPrimerDemo />
    </div>
  );
};

export default HomeScreen;
