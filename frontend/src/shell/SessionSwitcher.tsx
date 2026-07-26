import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiBase } from '../lib/api';

interface SessionSummary {
  session_id: string;
  name: string;
  step_count: number;
  cluster_count: number;
  created_at: string;
  updated_at: string;
}

// Minimal session picker for `/research` -- ResearchAggregator itself already
// carries a fuller session bar (create/save/delete) for the *active* session;
// this is the entry point that lets you pick which session to open at
// `/research/:sessionId` before that bar has anything loaded.
export const SessionSwitcher: React.FC = () => {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    fetch(`${apiBase()}/api/v1/research/sessions`)
      .then((res) => (res.ok ? res.json() : []))
      .then(setSessions)
      .catch(() => {});
  }, []);

  return (
    <div className="glass-panel p-6 rounded-xl border border-gray-700/50">
      <h2 className="text-2xl font-bold mb-4">Research Sessions</h2>
      {sessions.length === 0 && (
        <p className="text-sm text-gray-500">
          No saved sessions yet. Open a session below to create one, or continue straight into a
          fresh session.
        </p>
      )}
      <div className="space-y-2 mb-4">
        {sessions.map((s) => (
          <button
            key={s.session_id}
            onClick={() => navigate(`/research/${s.session_id}`)}
            className="w-full text-left btn-glass px-4 py-3 flex items-center justify-between"
          >
            <span>{s.name}</span>
            <span className="text-xs text-gray-500">
              {s.step_count} steps, {s.cluster_count} clusters
            </span>
          </button>
        ))}
      </div>
      <button className="btn-primary px-6 py-2" onClick={() => navigate('/research/new')}>
        Open Workspace
      </button>
    </div>
  );
};

export default SessionSwitcher;
