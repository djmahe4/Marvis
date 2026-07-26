import { createBrowserRouter, Navigate } from 'react-router-dom';
import WorkspaceShell from './shell/WorkspaceShell';
import LayoutDashboardHome from './shell/LayoutDashboardHome';
import SessionSwitcher from './shell/SessionSwitcher';
import ResearchWorkspaceRoute from './features/research/ResearchWorkspaceRoute';
import CircuitBuilderRoute from './features/circuits/CircuitBuilderRoute';
import WikiSearch from './features/knowledge/WikiSearch';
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

// Phase 9: new surfaces (Home, Ingest, Personas, Circuit Studio, Source
// Lists) land alongside the Phase 7/8 screens. `/circuits` is now the
// CircuitLibrary; the old fixed 3-qubit visualizer stays reachable at
// `/circuits/legacy` ("classic view") rather than being replaced.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <WorkspaceShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'dashboard', element: <LayoutDashboardHome /> },
      { path: 'ingest', element: <IngestPage /> },
      { path: 'sources', element: <SourceListManager /> },
      { path: 'sources/:id', element: <SourceListEditor /> },
      { path: 'personas', element: <PersonaGallery /> },
      { path: 'personas/:id', element: <PersonaEditor /> },
      { path: 'circuits', element: <CircuitLibrary /> },
      { path: 'circuits/legacy', element: <CircuitBuilderRoute /> },
      { path: 'circuits/new', element: <CircuitStudio /> },
      { path: 'circuits/:id', element: <CircuitStudio /> },
      { path: 'research', element: <SessionSwitcher /> },
      { path: 'research/:sessionId', element: <ResearchWorkspaceRoute /> },
      { path: 'knowledge', element: <WikiSearch /> },
      { path: 'agents', element: <AgentOrchestratorVisualizer /> },
      { path: 'analytics', element: <LearningAnalytics /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export default router;
