import React, { useState } from 'react';
import { Settings, Play, RefreshCcw, Zap } from 'lucide-react';
import type { ReasoningConfig } from '../App';

interface QuantumCircuitVisualizerProps {
  reasoningConfig: ReasoningConfig | null;
  onApplyReasoningConfig: (config: ReasoningConfig) => void;
}

const apiBase = () => {
  const host = window.location.hostname ? `${window.location.hostname}:8000` : 'localhost:8000';
  return `${window.location.protocol}//${host}`;
};

const QuantumCircuitVisualizer: React.FC<QuantumCircuitVisualizerProps> = ({
  reasoningConfig,
  onApplyReasoningConfig,
}) => {
  const [circuit, setCircuit] = useState<string[][]>([[], [], []]);
  const [compiled, setCompiled] = useState<ReasoningConfig | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const addGate = (qubitIndex: number, gate: string) => {
    setCircuit(prev => {
      const newCircuit = [...prev];
      newCircuit[qubitIndex] = [...newCircuit[qubitIndex], gate];
      return newCircuit;
    });
  };

  const measure = async () => {
    setCompiling(true);
    setStatusMessage('Compiling circuit into a reasoning-loop config...');
    setCompiled(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/circuit/compile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ circuit }),
      });
      if (response.ok) {
        const data: ReasoningConfig = await response.json();
        setCompiled(data);
        setStatusMessage('Compiled. Apply it to use in Research analysis.');
      } else {
        setStatusMessage('Failed to compile circuit.');
      }
    } catch (err) {
      console.error(err);
      setStatusMessage('Error compiling circuit.');
    } finally {
      setCompiling(false);
    }
  };

  const clear = () => {
    setCircuit([[], [], []]);
    setCompiled(null);
    setStatusMessage('');
  };

  return (
    <div className="glass-panel p-6 rounded-xl">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
        <Settings className="w-6 h-6 text-purple-400" />
        Quantum Circuit Visualizer
      </h2>

      <div className="flex gap-4 mb-6">
        <button onClick={() => addGate(0, 'H')} className="btn-glass px-4 py-2">Add H (q0)</button>
        <button onClick={() => addGate(1, 'CNOT')} className="btn-glass px-4 py-2">Add CNOT (q1)</button>
        <button onClick={() => addGate(2, 'X')} className="btn-glass px-4 py-2">Add X (q2)</button>
      </div>

      <div className="space-y-4 mb-8 font-mono">
        {circuit.map((qubit, i) => (
          <div key={i} className="flex items-center gap-4">
            <span className="w-8 font-bold">q{i}</span>
            <div className="flex-1 h-12 border-b-2 border-gray-600 flex items-center gap-2 px-4 relative">
              {qubit.map((gate, j) => (
                <div key={j} className="w-10 h-10 bg-purple-600/50 border border-purple-400 flex items-center justify-center rounded backdrop-blur z-10">
                  {gate}
                </div>
              ))}
              <div className="absolute inset-0 top-1/2 -translate-y-1/2 h-0.5 bg-gray-600 w-full z-0" />
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-4 items-center">
        <button onClick={measure} className="btn-primary flex items-center gap-2 px-6 py-2" disabled={compiling}>
          <Play className="w-4 h-4" /> {compiling ? 'Compiling...' : 'Measure / Collapse'}
        </button>
        <button onClick={clear} className="btn-glass flex items-center gap-2 px-6 py-2">
          <RefreshCcw className="w-4 h-4" /> Clear
        </button>
        {statusMessage && <span className="text-sm text-gray-300">{statusMessage}</span>}
      </div>

      {compiled && (
        <div className="mt-8">
          <h3 className="text-xl font-semibold mb-4">Derived Reasoning Config</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="glass-panel p-4 text-center">
              <div className="text-xs text-gray-400 mb-1">Branches</div>
              <div className="text-2xl font-bold text-purple-400">{compiled.branches}</div>
            </div>
            <div className="glass-panel p-4 text-center">
              <div className="text-xs text-gray-400 mb-1">Entanglement</div>
              <div className="text-2xl font-bold text-purple-400">{(compiled.entanglement_strength * 100).toFixed(0)}%</div>
            </div>
            <div className="glass-panel p-4 text-center">
              <div className="text-xs text-gray-400 mb-1">Depth</div>
              <div className="text-2xl font-bold text-purple-400">{compiled.reasoning_depth}</div>
            </div>
            <div className="glass-panel p-4 text-center">
              <div className="text-xs text-gray-400 mb-1">Inverted</div>
              <div className="text-2xl font-bold text-purple-400">{compiled.invert ? 'Yes' : 'No'}</div>
            </div>
          </div>
          <button
            onClick={() => onApplyReasoningConfig(compiled)}
            className="btn-primary flex items-center gap-2 px-6 py-2 mt-4"
          >
            <Zap className="w-4 h-4" /> Apply as Reasoning Config
          </button>
          {reasoningConfig && (
            <p className="text-xs text-gray-500 mt-2">
              Active config: {reasoningConfig.branches} branches, {(reasoningConfig.entanglement_strength * 100).toFixed(0)}% entanglement
              {reasoningConfig.invert ? ', inverted bias' : ''} — used by Research analysis.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default QuantumCircuitVisualizer;
