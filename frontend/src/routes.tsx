import { createBrowserRouter, Navigate } from 'react-router-dom';
import WorkspaceShell from './shell/WorkspaceShell';
import SessionSwitcher from './shell/SessionSwitcher';
import ResearchWorkspaceRoute from './features/research/ResearchWorkspaceRoute';
import WikiWorkspace from './features/knowledge/WikiWorkspace';
import WikiVaultPage from './features/wiki/WikiVaultPage';
import AgentOrchestratorVisualizer from './features/agents/AgentOrchestratorVisualizer';
import LearningAnalytics from './features/analytics/LearningAnalytics';
import PersonaGallery from './features/personas/PersonaGallery';
import PersonaEditor from './features/personas/PersonaEditor';
import CircuitLibrary from './features/circuits/CircuitLibrary';
import CircuitStudio from './features/circuits/CircuitStudio';
import SourceListManager from './features/sources/SourceListManager';
import SourceListEditor from './features/sources/SourceListEditor';
import IngestPage from './features/ingest/IngestPage';
import HomeScreen from './features/home/HomeScreen';

import LiveRunPage from './features/live/LiveRunPage';

// Phase 10 cleanup: the Phase-7 placeholder `/dashboard` (a leftover
// AgentOrchestratorVisualizer + LearningAnalytics pairing, unlinked from nav
// once HomeScreen landed) and `/circuits/legacy` (the old fixed 3-qubit
// visualizer, superseded by CircuitStudio's real qubit/gate/persona-binding
// grid) are removed -- keeping duplicate surfaces around after their
// replacements landed was exactly what made the app confusing to navigate.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <WorkspaceShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'run/:sessionId', element: <LiveRunPage /> },
      { path: 'ingest', element: <IngestPage /> },
      { path: 'sources', element: <SourceListManager /> },
      { path: 'sources/:id', element: <SourceListEditor /> },
      { path: 'personas', element: <PersonaGallery /> },
      { path: 'personas/:id', element: <PersonaEditor /> },
      { path: 'circuits', element: <CircuitLibrary /> },
      { path: 'circuits/new', element: <CircuitStudio /> },
      { path: 'research', element: <SessionSwitcher /> },
      { path: 'research/:sessionId', element: <ResearchWorkspaceRoute /> },
      { path: 'chat', element: <SessionSwitcher /> },
      { path: 'chat/:sessionId', element: <ResearchWorkspaceRoute /> },
      { path: 'knowledge', element: <WikiWorkspace /> },
      { path: 'wiki', element: <WikiVaultPage /> },
      { path: 'agents', element: <AgentOrchestratorVisualizer /> },
      { path: 'analytics', element: <LearningAnalytics /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export default router;
