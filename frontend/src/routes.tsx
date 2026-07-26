import { createBrowserRouter, Navigate } from 'react-router-dom';
import WorkspaceShell from './shell/WorkspaceShell';
import LayoutDashboardHome from './shell/LayoutDashboardHome';
import SessionSwitcher from './shell/SessionSwitcher';
import ResearchWorkspaceRoute from './features/research/ResearchWorkspaceRoute';
import CircuitBuilderRoute from './features/circuits/CircuitBuilderRoute';
import WikiSearch from './features/knowledge/WikiSearch';
import AgentOrchestratorVisualizer from './features/agents/AgentOrchestratorVisualizer';
import LearningAnalytics from './features/analytics/LearningAnalytics';

// Phase 7: port existing screens in unmodified. New surfaces (Home, Ingest,
// Personas, Circuit Studio, Source Lists) are Phase 9 -- routes without a
// screen yet are simply omitted here rather than stubbed, per the task brief.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <WorkspaceShell />,
    children: [
      { index: true, element: <LayoutDashboardHome /> },
      { path: 'research', element: <SessionSwitcher /> },
      { path: 'research/:sessionId', element: <ResearchWorkspaceRoute /> },
      { path: 'circuits', element: <CircuitBuilderRoute /> },
      { path: 'knowledge', element: <WikiSearch /> },
      { path: 'agents', element: <AgentOrchestratorVisualizer /> },
      { path: 'analytics', element: <LearningAnalytics /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export default router;
