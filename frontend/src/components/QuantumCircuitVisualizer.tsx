import React, { useState } from 'react';
import { Settings, Play, RefreshCcw } from 'lucide-react';

const QuantumCircuitVisualizer: React.FC = () => {
  const [circuit, setCircuit] = useState<string[][]>([[], [], []]);
  const [results, setResults] = useState<{ state: string; prob: number }[] | null>(null);

  const addGate = (qubitIndex: number, gate: string) => {
    setCircuit(prev => {
      const newCircuit = [...prev];
      newCircuit[qubitIndex] = [...newCircuit[qubitIndex], gate];
      return newCircuit;
    });
  };

  const measure = () => {
    // Dummy measurement logic
    setResults([
      { state: '|000⟩', prob: 0.25 },
      { state: '|001⟩', prob: 0.25 },
      { state: '|010⟩', prob: 0.25 },
      { state: '|011⟩', prob: 0.25 }
    ]);
  };

  const clear = () => {
    setCircuit([[], [], []]);
    setResults(null);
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

      <div className="flex gap-4">
        <button onClick={measure} className="btn-primary flex items-center gap-2 px-6 py-2">
          <Play className="w-4 h-4" /> Measure / Collapse
        </button>
        <button onClick={clear} className="btn-glass flex items-center gap-2 px-6 py-2">
          <RefreshCcw className="w-4 h-4" /> Clear
        </button>
      </div>

      {results && (
        <div className="mt-8">
          <h3 className="text-xl font-semibold mb-4">Output Probabilities</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {results.map((res, i) => (
              <div key={i} className="glass-panel p-4 text-center">
                <div className="text-lg font-mono mb-2">{res.state}</div>
                <div className="text-2xl font-bold text-purple-400">{(res.prob * 100).toFixed(1)}%</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default QuantumCircuitVisualizer;
