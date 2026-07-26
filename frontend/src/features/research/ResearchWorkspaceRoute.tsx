import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ResearchAggregator from './ResearchAggregator';
import { useWorkspace } from '../../shell/WorkspaceContext';

// Route wrapper for /research/:sessionId. ResearchAggregator's internals are
// unmodified (per the plan); only how it gets/sets the active session
// changes -- from App.tsx's local useState to the route param, kept in sync
// with WorkspaceContext so a page refresh or deep link restores correctly
// and reasoningConfig hand-off with the Circuit Builder keeps working.
export const ResearchWorkspaceRoute: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { reasoningConfig, setReasoningConfig, setActiveSessionId } = useWorkspace();

  // "new" is the SessionSwitcher's "Open Workspace" affordance -- no session
  // selected yet, ResearchAggregator can still create one.
  const activeSessionId = sessionId && sessionId !== 'new' ? sessionId : null;

  const handleSessionChange = (id: string | null) => {
    setActiveSessionId(id);
    navigate(id ? `/research/${id}` : '/research/new', { replace: true });
  };

  return (
    <ResearchAggregator
      reasoningConfig={reasoningConfig}
      activeSessionId={activeSessionId}
      onSessionChange={handleSessionChange}
      onRestoreReasoningConfig={setReasoningConfig}
    />
  );
};

export default ResearchWorkspaceRoute;
