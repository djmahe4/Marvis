// frontend/src/features/circuits/CircuitStudio.tsx
// /circuits/:id -- THE REAL GATE GRID. Add/remove qubits, drag gates onto
// (qubit, column) cells, bind each lane to a persona, draw the CNOT/CZ/SWAP
// control->target link, delete gates, save, attach, preview a bound
// persona's system prompt, and show the compiled lanes[] breakdown plus a
// live Mermaid reasoning graph. Reuses lib/dnd.ts's
// DRAG_MIME_TYPE/DragEnterCounter pattern established by ClusterBoard.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Minus, Save, Play, Eye } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Select from '../../ui/Select';
import Badge from '../../ui/Badge';
import Spinner from '../../ui/Spinner';
import Modal from '../../ui/Modal';
import MermaidDiagram from '../../ui/MermaidDiagram';
import { DRAG_MIME_TYPE, DragEnterCounter } from '../../lib/dnd';
import type { GateOp, GateName, ReasoningConfig } from '../../types';
import { usePersonas } from '../personas/hooks';
import { useWorkspace } from '../../shell/WorkspaceContext';
import {
  useCircuit,
  useCreateCircuit,
  useUpdateCircuit,
  useAttachCircuit,
  useCompileCircuitV2,
  useRunCircuit,
} from './hooks';
import RunPanel from './RunPanel';

// Grouped so the palette reads as single-qubit / rotation / phase /
// two-qubit / control, matching the gate semantics table in circuit.py.
const GATE_GROUPS: Array<{ label: string; gates: GateName[] }> = [
  { label: 'Single-qubit', gates: ['H', 'X', 'Y', 'Z'] },
  { label: 'Rotation', gates: ['RX', 'RY', 'RZ'] },
  { label: 'Phase', gates: ['S', 'SDG', 'T', 'TDG'] },
  { label: 'Two-qubit', gates: ['CNOT', 'CZ', 'SWAP'] },
  { label: 'Control', gates: ['MEASURE', 'BARRIER'] },
];
const PARAM_GATES = new Set<GateName>(['RX', 'RY', 'RZ']);
const TWO_QUBIT_GATES = new Set<GateName>(['CNOT', 'CX', 'CZ', 'SWAP']);
const COLUMN_COUNT = 8;

interface PendingPlacement {
  qubit: number;
  column: number;
  gate: GateName;
  target: string;
  param: string;
}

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
  const [hoverCell, setHoverCell] = useState<string | null>(null);
  const [previewPersonaId, setPreviewPersonaId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPlacement | null>(null);

  const counterRef = useRef(new DragEnterCounter());

  const activePersona = useMemo(
    () => personas?.find((p) => p.persona_id === previewPersonaId),
    [personas, previewPersonaId]
  );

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

  const commitGate = (placement: PendingPlacement) => {
    const { qubit, column, gate } = placement;
    let target: number | null = null;
    if (TWO_QUBIT_GATES.has(gate)) {
      const parsed = Number(placement.target);
      if (Number.isNaN(parsed) || parsed < 0 || parsed >= qubitCount || parsed === qubit) return;
      target = parsed;
    }
    let param: number | null = null;
    if (PARAM_GATES.has(gate)) {
      const parsed = Number(placement.param);
      param = Number.isNaN(parsed) ? 0.5 : Math.min(1, Math.max(0, parsed));
    }
    setGates((prev) => [
      ...prev.filter((g) => !(g.qubit === qubit && g.column === column)),
      { gate, qubit, column, target, param, label: null },
    ]);
    setPending(null);
  };

  const handleDrop = (qubit: number, column: number, gateType: GateName) => {
    if (TWO_QUBIT_GATES.has(gateType)) {
      setPending({
        qubit,
        column,
        gate: gateType,
        target: String((qubit + 1) % qubitCount),
        param: '0.5',
      });
      return;
    }
    if (PARAM_GATES.has(gateType)) {
      setPending({ qubit, column, gate: gateType, target: '', param: '0.5' });
      return;
    }
    setGates((prev) => [
      ...prev.filter((g) => !(g.qubit === qubit && g.column === column)),
      { gate: gateType, qubit, column, target: null, param: null, label: null },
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

  // Live/auto-compile: recompile on load and (debounced) whenever the gate
  // grid changes, so the Mermaid reasoning graph tracks the circuit
  // dynamically rather than requiring an explicit Compile click.
  useEffect(() => {
    const handle = setTimeout(() => {
      compileMutation.mutate({ qubitCount, gates, bindings });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, 400);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qubitCount, gates, bindings]);

  const linkGates = useMemo(
    () => gates.filter((g) => TWO_QUBIT_GATES.has(g.gate) && g.target !== null),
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
        <div className="space-y-2">
          {GATE_GROUPS.map((group) => (
            <div key={group.label} className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-gray-500 w-24 shrink-0">{group.label}</span>
              {group.gates.map((gate) => (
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
          ))}
        </div>
      </Panel>

      {pending && (
        <Panel accent="green">
          <div className="flex items-center gap-3 flex-wrap text-sm">
            <span className="text-gray-300">
              Placing <strong>{pending.gate}</strong> on q{pending.qubit}, column {pending.column}
            </span>
            {TWO_QUBIT_GATES.has(pending.gate) && (
              <label className="flex items-center gap-2">
                Target qubit
                <Select
                  value={pending.target}
                  onChange={(e) => setPending({ ...pending, target: e.target.value })}
                >
                  {Array.from({ length: qubitCount })
                    .map((_, q) => q)
                    .filter((q) => q !== pending.qubit)
                    .map((q) => (
                      <option key={q} value={q}>q{q}</option>
                    ))}
                </Select>
              </label>
            )}
            {PARAM_GATES.has(pending.gate) && (
              <label className="flex items-center gap-2">
                Angle (0..1)
                <Input
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  value={pending.param}
                  onChange={(e) => setPending({ ...pending, param: e.target.value })}
                  className="w-24"
                />
              </label>
            )}
            <Button variant="primary" onClick={() => commitGate(pending)}>Place</Button>
            <Button onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </Panel>
      )}

      <Panel accent="green" className="overflow-x-auto">
        <div className="relative" style={{ minWidth: COLUMN_COUNT * 64 + 216 }}>
          {Array.from({ length: qubitCount }).map((_, qubit) => (
            <div key={qubit} className="flex items-center gap-2 mb-2">
              <div className="w-52 shrink-0 flex items-center gap-1">
                {bindings[String(qubit)] && (
                  <button
                    type="button"
                    onClick={() => setPreviewPersonaId(bindings[String(qubit)])}
                    title="Preview Persona System Prompt"
                    className="p-1.5 text-gray-400 hover:text-purple-400 hover:bg-purple-500/10 rounded transition-colors shrink-0"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                )}
                <Select
                  value={bindings[String(qubit)] ?? ''}
                  onChange={(e) => setBinding(qubit, e.target.value)}
                  className="flex-1 min-w-0"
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
                        const gateType = e.dataTransfer.getData(DRAG_MIME_TYPE) as GateName;
                        if (gateType) handleDrop(qubit, column, gateType);
                      }}
                      onClick={() => gate && removeGate(qubit, column)}
                      className={`w-14 h-14 shrink-0 rounded-lg border flex items-center justify-center text-[11px] font-semibold cursor-pointer transition-colors ${
                        gate
                          ? 'bg-green-500/20 border-green-400/50 text-green-200'
                          : hoverCell === key
                            ? 'border-green-400 bg-green-500/10'
                            : 'border-white/10 hover:border-white/30'
                      }`}
                      title={gate ? 'Click to remove' : 'Drop a gate here'}
                    >
                      {gate
                        ? TWO_QUBIT_GATES.has(gate.gate)
                          ? `${gate.gate}${gate.target}`
                          : PARAM_GATES.has(gate.gate)
                            ? `${gate.gate}.${Math.round((gate.param ?? 0.5) * 10)}`
                            : gate.gate
                        : ''}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          <svg className="pointer-events-none absolute top-0 h-full" style={{ left: 216, zIndex: 1 }} width={COLUMN_COUNT * 64}>
            {linkGates.map((link, idx) => {
              const x = link.column * 64 + 28;
              const y1 = link.qubit * (56 + 8) + 28 + 8;
              const y2 = (link.target ?? link.qubit) * (56 + 8) + 28 + 8;
              const stroke =
                link.gate === 'SWAP'
                  ? 'rgb(96 165 250 / 0.7)'
                  : link.gate === 'CZ'
                    ? 'rgb(251 191 36 / 0.7)'
                    : 'rgb(74 222 128 / 0.7)';
              return (
                <line
                  key={idx}
                  x1={x} y1={y1} x2={x} y2={y2}
                  stroke={stroke}
                  strokeWidth={2}
                  strokeDasharray={link.gate === 'SWAP' ? '4 3' : undefined}
                />
              );
            })}
          </svg>
        </div>
      </Panel>

      {compileMutation.data?.mermaid && (
        <Panel accent="green">
          <h3 className="text-sm font-semibold text-gray-300 mb-3">Reasoning graph</h3>
          <MermaidDiagram chart={compileMutation.data.mermaid} className="overflow-x-auto" />
        </Panel>
      )}

      {/* Only a saved (persisted) circuit has an id to run -- new/unsaved
          circuits must be saved first. */}
      {id && <RunPanel circuitId={id} />}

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
                // qubit_count/columns/lanes/mermaid/etc, and gate_counts is a
                // wider Record<string, number>) -- pick just the compatible subset.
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

      {/* Persona Prompt Preview Modal */}
      <Modal open={!!activePersona} onClose={() => setPreviewPersonaId(null)} title={activePersona ? `Persona Prompt: ${activePersona.name}` : ''}>
        {activePersona && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <span>Model: <strong className="text-gray-200">{activePersona.model}</strong></span>
              <span>•</span>
              <span>Type: <strong className="text-gray-200">{activePersona.is_seed ? 'Seed Persona' : 'User Persona'}</strong></span>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-400 mb-1 block">System Prompt</label>
              <pre className="text-xs text-gray-200 bg-gray-900/80 p-3 rounded border border-gray-700 font-mono whitespace-pre-wrap max-h-96 overflow-y-auto">
                {activePersona.system_prompt || 'No system prompt specified.'}
              </pre>
            </div>
            {activePersona.capabilities.length > 0 && (
              <div>
                <label className="text-xs font-semibold text-gray-400 mb-1 block">Capabilities</label>
                <div className="flex flex-wrap gap-1">
                  {activePersona.capabilities.map((cap) => (
                    <Badge key={cap} color="purple">{cap}</Badge>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end pt-2">
              <Button onClick={() => setPreviewPersonaId(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default CircuitStudio;
