// frontend/src/features/circuits/CircuitLibrary.tsx
// /circuits -- list saved circuits, create new, link to the classic 3-qubit
// visualizer (now at /circuits/legacy) as "classic view".
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpu, Plus } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Badge from '../../ui/Badge';
import Spinner from '../../ui/Spinner';
import EmptyState from '../../ui/EmptyState';
import ErrorState from '../../ui/ErrorState';
import { useCircuits, useCreateCircuit } from './hooks';

export const CircuitLibrary: React.FC = () => {
  const navigate = useNavigate();
  const { data: circuits, isLoading, isError } = useCircuits();
  const createMutation = useCreateCircuit();

  const handleCreate = () => {
    createMutation.mutate(
      { name: 'Untitled circuit', qubit_count: 3, gates: [], bindings: {} },
      { onSuccess: (circuit) => navigate(`/circuits/${circuit.circuit_id}`) },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-100">Circuit Library</h2>
          <p className="text-sm text-gray-500">How they think -- persona reasoning DNA.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => navigate('/circuits/legacy')}>Classic view</Button>
          <Button variant="primary" onClick={handleCreate} disabled={createMutation.isPending}>
            <Plus className="w-4 h-4 inline mr-1" /> New circuit
          </Button>
        </div>
      </div>

      {isLoading && <Spinner />}
      {isError && <ErrorState message="Failed to load circuits." />}
      {!isLoading && !isError && (!circuits || circuits.length === 0) && (
        <EmptyState icon={<Cpu className="w-8 h-8 opacity-50" />} message="No saved circuits yet." />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {circuits?.map((circuit) => (
          <Panel
            key={circuit.circuit_id}
            accent="green"
            className="cursor-pointer hover:border-green-400/60"
            onClick={() => navigate(`/circuits/${circuit.circuit_id}`)}
          >
            <div className="flex items-start justify-between">
              <h3 className="font-semibold text-gray-100">{circuit.name}</h3>
              {circuit.is_seed && <Badge color="green">seed</Badge>}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {circuit.qubit_count} qubits · {circuit.gates.length} gates
            </p>
            {circuit.description && <p className="text-sm text-gray-400 mt-2 line-clamp-2">{circuit.description}</p>}
          </Panel>
        ))}
      </div>
    </div>
  );
};

export default CircuitLibrary;
