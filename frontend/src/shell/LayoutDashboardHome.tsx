import React from 'react';
import AgentOrchestratorVisualizer from '../features/agents/AgentOrchestratorVisualizer';
import LearningAnalytics from '../features/analytics/LearningAnalytics';

// Minimal placeholder Home -- the real Home screen ("what should I do next")
// is Phase 9. This preserves the previous default ("dashboard") tab's
// content (Agent Orchestrator + Learning Analytics side by side) so landing
// on `/` looks the same as the old default tab did.
export const LayoutDashboardHome: React.FC = () => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-96">
    <AgentOrchestratorVisualizer />
    <LearningAnalytics />
  </div>
);

export default LayoutDashboardHome;
