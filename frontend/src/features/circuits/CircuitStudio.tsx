// frontend/src/features/circuits/CircuitStudio.tsx
// /circuits/:id -- THE REAL GATE GRID. Add/remove qubits, drag gates onto
// (qubit, column) cells, bind each lane to a persona, draw the CNOT
// control->target link, delete gates, save, attach, and show the compiled
// lanes[] breakdown. Reuses lib/dnd.ts's DRAG_MIME_TYPE/DragEnterCounter
// pattern established by ClusterBoard.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Minus, Save, Play } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Select from '../../ui/Select';
import Badge from '../../ui/Badge';
import Spinner from '../../ui/Spinner';
import { DRAG_MIME_TYPE, DragEnterCounter } from '../../lib/dnd';
import type { GateOp, ReasoningConfig } from '../../types';
import { usePersonas } from '../personas/hooks';
import { useWorkspace } from '../../shell/WorkspaceContext';
import {
  useCircuit,
  useCreateCircuit,
  useUpdateCircuit,
  useAttachCircuit,
  useCompileCircuitV2,
} from './hooks';

const GATE_TYPES: GateOp['gate'][] = ['H', 'X', 'CNOT', 'MEASURE', 'RY', 'SWAP', 'BARRIER'];
const COLUMN_COUNT = 8;

export const CircuitStudio: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNew = !id;
  const { data: loaded, isLoading } = useCircuit(id);
  const { data: personas } = usePersonas();
  const createMutation = useCreateCircuit();
  const updateMutation = useUpdateCircuit();
  const attachMutation = useAttachCircuit();
  const compileMutation = useCompileCircuitV2();
  const { setReasoningConfig } = useWorkspace();

  const [name, setName] = useState('Untitled circuit');
  const [qubitCount, setQubitCount] = useState(3);
  const [gates, setGates] = useState<GateOp[]>([]);
  const [bindings, setBindings] = useState<Record<string, string>>({});
  const counterRef = useRef(new DragEnterCounter());
  const [hoverCell, setHoverCell] = useState<string | null>(null);

  useEffect(() => {
    if (loaded) {
      setName(loaded.name);
      setQubitCount(loaded.qubit_count);
      setGates(loaded.gates);
      setBindings(loaded.bindings);
    }
  }, [loaded]);

  const cellKey = (qubit: number, column: number) => `${qubit}:${column}`;

  const gateAt = (qubit: number, column: number) =>
    gates.find((g) => g.qubit === qubit && g.column === column);

  const handleDrop = (qubit: number, column: number, gateType: GateOp['gate']) => {
    let target: number | null = null;
    if (gateType === 'CNOT' || gateType === 'SWAP') {
      const input = window.prompt(`Target qubit for ${gateType} (0-${qubitCount - 1}):`, String((qubit + 1) % qubitCount));
      if (input === null) return;
      target = Number(input);
      if (Number.isNaN(target) || target < 0 || target >= qubitCount || target === qubit) return;
    }
    let param: number | null = null;
    if (gateType === 'RY') {
      const input = window.prompt('Stance intensity (0..1):', '0.5');
      if (input === null) return;
      param = Number(input);
    }
    setGates((prev) => [
      ...prev.filter((g) => !(g.qubit === qubit && g.column === column)),
      { gate: gateType, qubit, column, target, param, label: null },
    ]);
  };

  const removeGate = (qubit: number, column: number) => {
    setGates((prev) => prev.filter((g) => !(g.qubit === qubit && g.column === column)));
  };

  const setBinding = (qubit: number, personaId: string) => {
    setBindings((prev) => {
      const next = { ...prev };
      if (personaId) next[String(qubit)] = personaId;
      else delete next[String(qubit)];
      return next;
    });
  };

  const addQubit = () => setQubitCount((q) => Math.min(q + 1, 8));
  const removeQubit = () => {
    setQubitCount((q) => Math.max(1, q - 1));
    setGates((prev) => prev.filter((g) => g.qubit < qubitCount - 1 && (g.target ?? -1) < qubitCount - 1));
  };

  const handleSave = () => {
    const payload = { name, qubit_count: qubitCount, gates, bindings };
    if (isNew) {
      createMutation.mutate(payload, { onSuccess: (circuit) => navigate(`/circuits/${circuit.circuit_id}`) });
    } else if (id) {
      updateMutation.mutate({ circuitId: id, payload });
    }
  };

  const handleCompile = () => {
    compileMutation.mutate({ qubitCount, gates, bindings });
  };

  const cnotLinks = useMemo(
    () => gates.filter((g) => (g.gate === 'CNOT' || g.gate === 'SWAP') && g.target !== null),
    [gates],
  );

  if (id && isLoading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs" />
        <div className="flex gap-2">
          <Button onClick={removeQubit}><Minus className="w-4 h-4" /></Button>
          <Badge color="green">{qubitCount} qubits</Badge>
          <Button onClick={addQubit}><Plus className="w-4 h-4" /></Button>
          <Button onClick={handleCompile} disabled={compileMutation.isPending}>Compile</Button>
          <Button variant="primary" onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending}>
            <Save className="w-4 h-4 inline mr-1" /> Save
          </Button>
          {id && (
            <Button
              onClick={() => {
                const personaId = window.prompt('Attach to persona id (blank to skip):') || null;
                attachMutation.mutate({ circuitId: id, personaId });
              }}
            >
              <Play className="w-4 h-4 inline mr-1" /> Attach
            </Button>
          )}
        </div>
      </div>

      <Panel accent="green">
        <h3 className="text-sm font-semibold text-gray-300 mb-3">Gate palette (drag onto grid)</h3>
        <div className="flex gap-2 flex-wrap">
          {GATE_TYPES.map((gate) => (
            <div
              key={gate}
              draggable
              onDragStart={(e) => e.dataTransfer.setData(DRAG_MIME_TYPE, gate)}
              className="px-3 py-1.5 rounded-lg border border-green-500/30 bg-green-500/10 text-green-300 text-sm cursor-grab select-none"
            >
              {gate}
            </div>
          ))}
        </div>
      </Panel>

      <Panel accent="green" className="overflow-x-auto">
        <div className="relative" style={{ minWidth: COLUMN_COUNT * 64 + 160 }}>
          {Array.from({ length: qubitCount }).map((_, qubit) => (
            <div key={qubit} className="flex items-center gap-2 mb-2">
              <div className="w-40 shrink-0">
                <Select
                  value={bindings[String(qubit)] ?? ''}
                  onChange={(e) => setBinding(qubit, e.target.value)}
                >
                  <option value="">q{qubit}: unbound</option>
                  {personas?.map((p) => (
                    <option key={p.persona_id} value={p.persona_id}>{p.name}</option>
                  ))}
                </Select>
              </div>
              <div className="flex gap-1">
                {Array.from({ length: COLUMN_COUNT }).map((__, column) => {
                  const gate = gateAt(qubit, column);
                  const key = cellKey(qubit, column);
                  return (
                    <div
                      key={key}
                      onDragOver={(e) => e.preventDefault()}
                      onDragEnter={() => {
                        counterRef.current.enter(key);
                        setHoverCell(key);
                      }}
                      onDragLeave={() => {
                        if (counterRef.current.leave(key)) setHoverCell((h) => (h === key ? null : h));
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        counterRef.current.reset();
                        setHoverCell(null);
                        const gateType = e.dataTransfer.getData(DRAG_MIME_TYPE) as GateOp['gate'];
                        if (gateType) handleDrop(qubit, column, gateType);
                      }}
                      onClick={() => gate && removeGate(qubit, column)}
                      className={`w-14 h-14 shrink-0 rounded-lg border flex items-center justify-center text-xs font-semibold cursor-pointer transition-colors ${
                        gate
                          ? 'bg-green-500/20 border-green-400/50 text-green-200'
                          : hoverCell === key
                            ? 'border-green-400/60 bg-green-500/10'
                            : 'border-white/10 text-gray-600'
                      }`}
                      title={gate ? 'Click to remove' : 'Drop a gate here'}
                    >
                      {gate ? (gate.gate === 'CNOT' || gate.gate === 'SWAP' ? `${gate.gate}${gate.target}` : gate.gate) : ''}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          <svg className="pointer-events-none absolute top-0 left-40 h-full" width={COLUMN_COUNT * 64} style={{ zIndex: 1 }}>
            {cnotLinks.map((link, idx) => {
              const x = link.column * 64 + 28;
              const y1 = link.qubit * (56 + 8) + 28 + 8;
              const y2 = (link.target ?? link.qubit) * (56 + 8) + 28 + 8;
              return (
                <line
                  key={idx}
                  x1={x} y1={y1} x2={x} y2={y2}
                  stroke="rgb(74 222 128 / 0.7)" strokeWidth={2}
                />
              );
            })}
          </svg>
        </div>
      </Panel>

      {compileMutation.data && (
        <Panel accent="green">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-300">Compiled lanes</h3>
            <Button
              onClick={() => {
                const c = compileMutation.data;
                if (!c) return;
                // ReasoningConfig is the legacy circuit_to_reasoning_config
                // shape; compile-v2's response is a superset (adds
                // qubit_count/columns/lanes/etc, and gate_counts is a wider
                // Record<string, number>) -- pick just the compatible subset.
                const legacy: ReasoningConfig = {
                  branches: c.branches,
                  entanglement_strength: c.entanglement_strength,
                  invert: c.invert,
                  reasoning_depth: c.reasoning_depth,
                  gate_counts: { H: c.gate_counts.H ?? 0, CNOT: c.gate_counts.CNOT ?? 0, X: c.gate_counts.X ?? 0 },
                };
                setReasoningConfig(legacy);
              }}
            >
              Apply as Reasoning Config
            </Button>
          </div>
          <div className="space-y-2">
            {compileMutation.data.lanes.map((lane) => (
              <div key={lane.qubit} className="flex items-center justify-between text-sm border-b border-white/5 pb-1.5">
                <span className="text-gray-300">q{lane.qubit} {lane.persona_name ? `(${lane.persona_name})` : '(unbound)'}</span>
                <span className="text-gray-500">
                  stance={lane.stance} branches={lane.branch_factor} depth={lane.depth}
                  {lane.entangled_with.length > 0 && ` entangled=${lane.entangled_with.join(',')}`}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-gray-500 flex gap-4 flex-wrap">
            <span>branches={compileMutation.data.branches}</span>
            <span>entanglement={compileMutation.data.entanglement_strength}</span>
            <span>invert={String(compileMutation.data.invert)}</span>
            <span>depth={compileMutation.data.reasoning_depth}</span>
            <span>requires_hitl={String(compileMutation.data.requires_hitl)}</span>
          </div>
        </Panel>
      )}
    </div>
  );
};

export default CircuitStudio;
