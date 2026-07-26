import React from 'react';
import QuantumCircuitVisualizer from './QuantumCircuitVisualizer';
import { useWorkspace } from '../../shell/WorkspaceContext';

// Route wrapper for /circuits. QuantumCircuitVisualizer is ported as-is; the
// reasoningConfig hand-off with Research now flows through WorkspaceContext
// instead of App.tsx's local useState.
export const CircuitBuilderRoute: React.FC = () => {
  const { reasoningConfig, setReasoningConfig } = useWorkspace();
  return (
    <div className="max-w-3xl">
      <QuantumCircuitVisualizer reasoningConfig={reasoningConfig} onApplyReasoningConfig={setReasoningConfig} />
    </div>
  );
};

export default CircuitBuilderRoute;
