// frontend/src/features/research/panels/SessionBar.tsx
// Presentational session-management bar, extracted from ResearchAggregator.
// Session CRUD orchestration (which touches nearly every other panel's
// state on load) stays in ResearchAggregator; this component just renders
// the picker/create/save/delete UI and owns the transient "new session
// name" input.
import React, { useState } from 'react';
import { FolderOpen, Save, Plus, Trash2 } from 'lucide-react';
import type { SessionSummary } from '../types';

interface SessionBarProps {
  sessions: SessionSummary[];
  activeSessionId: string | null;
  onCreateSession: (name: string) => void;
  onSelectSession: (id: string) => void;
  onSaveSession: () => void;
  onDeleteSession: (id: string) => void;
  savingSession: boolean;
  sessionStatus: string;
  lastSavedAt: string | null;
}

const SessionBar: React.FC<SessionBarProps> = ({
  sessions,
  activeSessionId,
  onCreateSession,
  onSelectSession,
  onSaveSession,
  onDeleteSession,
  savingSession,
  sessionStatus,
  lastSavedAt,
}) => {
  const [sessionName, setSessionName] = useState('');

  const handleCreate = () => {
    onCreateSession(sessionName);
    setSessionName('');
  };

  return (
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
          onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
        />
        <button className="btn-glass px-4 py-2 flex items-center gap-1 whitespace-nowrap" onClick={handleCreate}>
          <Plus className="w-4 h-4" /> New Session
        </button>
        <select
          className="input-glass flex-1"
          value={activeSessionId ?? ''}
          onChange={(e) => e.target.value && onSelectSession(e.target.value)}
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
              onClick={onSaveSession}
              disabled={savingSession}
            >
              <Save className="w-4 h-4" /> {savingSession ? 'Saving...' : 'Save'}
            </button>
            <button
              className="btn-glass px-4 py-2 flex items-center gap-1 whitespace-nowrap border-red-500/50 text-red-400 hover:bg-red-500/10"
              onClick={() => onDeleteSession(activeSessionId)}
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
  );
};

export default SessionBar;
