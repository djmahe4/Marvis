// frontend/src/features/home/QuantumPrimerDemo.tsx
// Interactive Quantum Computing & Reasoning Primer for the Marvis Landing Page.
// 100% client-side simulation with ZERO Gemini API dependency.
//
// This mirrors the real gate semantics implemented in
// marvis/quantum/circuit.py (compile_circuit) and marvis/quantum/reasoning.py
// (QuantumReasoningLoop) -- every number here (0.35 start confidence for an
// adversarial branch, +0.2*theta for RY, +/-0.25 for S/SDG, etc.) is the
// literal constant used server-side, not an approximation invented for the
// demo. See circuit.py's PHASE_GATES table and reasoning.py's
// apply_ry/apply_phase/apply_rx/swap_lanes/barrier for the source of truth.
import React, { useState } from 'react';
import {
  Zap, GitMerge, ShieldAlert, Sliders, CheckCircle, RefreshCw, Sparkles, Layers,
  Play, EyeOff, Repeat, PauseOctagon, Waves, ArrowRightLeft,
} from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Badge from '../../ui/Badge';

type Stance = 'neutral' | 'adversarial' | 'skeptic';

interface BranchSimulation {
  id: string;
  lane: number;
  persona: string;
  hypothesis: string;
  confidence: number;
  stance: Stance;
  polarity: 1 | -1;
  evidence: string[];
}

// The demo's 4-column narrative maps directly onto circuit_runner.py's
// `for column in range(depth)` loop: within a real column the engine runs
// entanglement -> RX -> RY -> RZ/phase -> SWAP -> BARRIER -> MEASURE-halt in
// that fixed order (marvis/quantum/circuit_runner.py:85-136). Splitting
// those into separate "steps" here is a teaching simplification -- a real
// circuit can place any of these gates in the same column -- but the
// left-to-right order below is the engine's actual execution order.
const STEPS = [
  { id: 0, label: 'Superposition & Stance', hint: 'H / X / Y / Z -- column 0' },
  { id: 1, label: 'Rotation & Phase', hint: 'RX / RY / RZ / S / T -- column 1' },
  { id: 2, label: 'Coupling', hint: 'CNOT / CZ / SWAP -- column 2' },
  { id: 3, label: 'Barrier', hint: 'checkpoint sync -- column 3' },
  { id: 4, label: 'Measure', hint: 'HITL collapse -- column 4' },
] as const;

type StanceGate = 'none' | 'X' | 'Y' | 'Z';
type CouplingGate = 'none' | 'CNOT' | 'CZ' | 'SWAP';

export const QuantumPrimerDemo: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'primer' | 'interactive'>('primer');

  // Interactive Mini-Circuit State
  const [hasSuperposition, setHasSuperposition] = useState(true);
  const [stanceGate, setStanceGate] = useState<StanceGate>('none');
  const [rxWiden, setRxWiden] = useState(false);
  const [ryAngle, setRyAngle] = useState(0.7);
  const [rzBias, setRzBias] = useState(0.5); // 0.5 = neutral (maps to confidence_bias 0)
  const [couplingGate, setCouplingGate] = useState<CouplingGate>('CNOT');
  const [collapsedBranch, setCollapsedBranch] = useState<string | null>(null);
  const [step, setStep] = useState(0);

  const q1Polarity: 1 | -1 = stanceGate === 'Z' ? -1 : 1;
  const q1Stance: Stance = stanceGate === 'Z' ? 'skeptic' : stanceGate === 'none' ? 'neutral' : 'adversarial';

  // Compute Branches dynamically from client-side state, cumulative across
  // the reached step -- exactly like a real run: each column snapshot only
  // reflects the gates that have executed so far (marvis/quantum/reasoning.py
  // QuantumMemory.snapshot is appended once per column, not all at once).
  const getBranches = (): BranchSimulation[] => {
    if (collapsedBranch) {
      const isQ0 = collapsedBranch.startsWith('q0');
      return [
        {
          id: collapsedBranch,
          lane: isQ0 ? 0 : 1,
          persona: isQ0 ? 'Security Researcher' : 'Contrarian Analyst',
          hypothesis: isQ0 ? 'Primary CVE Exploit Payload Path' : 'Unrecognized Edge-case Vector',
          confidence: 0.95,
          stance: isQ0 ? 'neutral' : q1Stance,
          polarity: isQ0 ? 1 : q1Polarity,
          evidence: ['reviewer:you', 'rationale:HITL approved', 'measurement collapsed 3 branches -> 1'],
        },
      ];
    }

    // --- Column 0: superposition (H) + stance (X/Y/Z), always applied ---
    const q0Confidence0 = 0.5;
    const q1Confidence0 = stanceGate === 'none' ? 0.5 : 0.35; // adversarial/reframe start low, per reasoning.py:161-164
    const q1Hypothesis =
      stanceGate === 'X'
        ? '[contrarian] Challenge and invert this: Standard Defense Verification'
        : stanceGate === 'Y'
          ? '[reframe] Assume the opposite premise and reconsider: Standard Defense Verification'
          : 'Standard Defense Verification';

    const q0Evidence: string[] = ['superposition: hadamard branch'];
    const q1Evidence: string[] = stanceGate === 'none' ? ['initial hypothesis'] : [`stance:${stanceGate.toLowerCase()}`];

    let q0Conf = q0Confidence0;
    let q1Conf = q1Confidence0;

    // --- Column 1: RX (breadth) / RY (intensity) / RZ (confidence_bias) ---
    if (step >= 1) {
      if (ryAngle !== 0.5) {
        const delta = 0.2 * Math.max(0, Math.min(1, ryAngle)); // reasoning.py apply_ry
        q0Conf = Math.min(1, Math.max(0, q0Conf + delta)); // q0 polarity is always +1 here
        q0Evidence.push(`ry:${ryAngle.toFixed(2)} (+${delta.toFixed(2)})`);
      }
      if (rzBias !== 0.5) {
        const bias = (rzBias - 0.5) * 2; // reasoning.py: confidence_bias = (param-0.5)*2
        q1Conf = Math.min(1, Math.max(0, q1Conf + bias * q1Polarity));
        q1Evidence.push(`rz:${rzBias.toFixed(2)} (bias ${(bias * q1Polarity).toFixed(2)}, polarity ${q1Polarity})`);
      }
    }

    // --- Column 2: coupling (CNOT directional / CZ symmetric / SWAP) ---
    let personaQ0 = 'Security Researcher';
    let personaQ1 = 'Contrarian Analyst';
    if (step >= 2 && couplingGate !== 'none') {
      const strength = 0.1; // default entanglement_strength in reasoning.py
      if (couplingGate === 'CNOT') {
        // Directional: only the TARGET lane (q1) absorbs -- reasoning.py
        // entanglement(pairs=...) only bumps `dst`, never `src`.
        q1Conf = Math.min(1, Math.max(0, q1Conf + strength * q1Polarity));
        q1Evidence.push('cnot:q0->q1');
      } else if (couplingGate === 'CZ') {
        // Symmetric: BOTH lanes absorb each other's evidence.
        q0Conf = Math.min(1, Math.max(0, q0Conf + strength));
        q1Conf = Math.min(1, Math.max(0, q1Conf + strength * q1Polarity));
        q0Evidence.push('cz:q0<->q1');
        q1Evidence.push('cz:q0<->q1');
      } else if (couplingGate === 'SWAP') {
        // SWAP exchanges persona binding/stance between lanes -- the branch
        // ids (q0b0/q1b0) keep their lane position, only the persona payload
        // moves (reasoning.py::swap_lanes).
        personaQ0 = 'Contrarian Analyst';
        personaQ1 = 'Security Researcher';
        q0Evidence.push('swap:q0<->q1');
        q1Evidence.push('swap:q0<->q1');
      }
    }

    // --- Column 3: barrier -- pure sync checkpoint, no state mutation ---
    if (step >= 3) {
      q0Evidence.push('barrier: column synced');
      q1Evidence.push('barrier: column synced');
    }

    const branches: BranchSimulation[] = [
      {
        id: 'q0b0',
        lane: 0,
        persona: personaQ0,
        hypothesis: 'Primary CVE Exploit Payload Path',
        confidence: Number(q0Conf.toFixed(2)),
        stance: 'neutral',
        polarity: 1,
        evidence: q0Evidence,
      },
    ];

    if (hasSuperposition) {
      branches.push({
        id: 'q0b1',
        lane: 0,
        persona: personaQ0,
        hypothesis: 'Alternative Secondary Memory Leak Path',
        confidence: 0.45,
        stance: 'neutral',
        polarity: 1,
        evidence: ['superposition: hadamard branch'],
      });
    }

    if (step >= 1 && rxWiden && hasSuperposition) {
      // RX widens breadth by spawning one extra branch, up to max_branches
      // -- reasoning.py::apply_rx.
      branches.push({
        id: 'q0b2',
        lane: 0,
        persona: personaQ0,
        hypothesis: '[rx-widened] Alternative Secondary Memory Leak Path',
        confidence: Number(Math.max(0, 0.45 - 0.1).toFixed(2)),
        stance: 'neutral',
        polarity: 1,
        evidence: [`rx:${1}`],
      });
    }

    branches.push({
      id: 'q1b0',
      lane: 1,
      persona: personaQ1,
      hypothesis: q1Hypothesis,
      confidence: Number(q1Conf.toFixed(2)),
      stance: q1Stance,
      polarity: q1Polarity,
      evidence: q1Evidence,
    });

    return branches;
  };

  const branches = getBranches();

  const resetSim = () => {
    setHasSuperposition(true);
    setStanceGate('none');
    setRxWiden(false);
    setRyAngle(0.7);
    setRzBias(0.5);
    setCouplingGate('CNOT');
    setCollapsedBranch(null);
    setStep(0);
  };

  const canAdvance = step < STEPS.length - 1 && !collapsedBranch;
  const nextStep = () => setStep((s) => Math.min(STEPS.length - 1, s + 1));
  const jumpToStep = (target: number) => {
    if (collapsedBranch) return;
    setStep(target);
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Selector */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-gray-800 pb-4">
        <div>
          <h3 className="text-lg font-bold text-gray-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-purple-400" /> Quantum-Inspired Reasoning Engine
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            How gate-based quantum circuits translate into parallel multi-persona agent execution.
          </p>
        </div>
        <div className="flex bg-gray-900 p-1 rounded-lg border border-gray-800 text-xs">
          <button
            onClick={() => setActiveTab('primer')}
            className={`px-3 py-1.5 rounded-md font-medium transition-all ${
              activeTab === 'primer' ? 'bg-purple-600 text-white shadow' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            Quantum Concept Map
          </button>
          <button
            onClick={() => setActiveTab('interactive')}
            className={`px-3 py-1.5 rounded-md font-medium transition-all ${
              activeTab === 'interactive' ? 'bg-purple-600 text-white shadow' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            Interactive Circuit Lab
          </button>
        </div>
      </div>

      {/* TAB 1: CONCEPT PRIMER */}
      {activeTab === 'primer' && (
        <div className="space-y-6">
          {/* Plain English Guide Banner */}
          <Panel accent="purple" className="space-y-3 bg-purple-950/20 border-purple-800/40">
            <div className="flex items-center gap-2 text-purple-300 font-bold text-base">
              <Sparkles className="w-5 h-5 text-purple-400" /> Quantum Physics vs. AI Thinking: In Plain English
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              You don't need a degree in quantum mechanics to understand Marvis! In traditional programming, computers solve problems one step at a time (like reading a book line by line). Quantum computing allows multiple possibilities to be considered <strong>simultaneously</strong>. Marvis takes these exact quantum physics concepts and maps them onto <strong>multi-agent AI reasoning</strong>.
            </p>
          </Panel>

          {/* Single Unified Gate-by-Gate Metaphors & Operations Grid */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-gray-200 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-purple-400" /> Quantum Gate Metaphors & AI Reasoning Reference
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* 1. H Gate */}
              <Panel accent="blue" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-blue-400 font-bold text-sm flex items-center gap-2">
                      <Zap className="w-4 h-4" /> Hadamard (H) Gate
                    </span>
                    <Badge color="blue">Superposition</Badge>
                  </div>
                  <div className="text-xs text-blue-300 bg-blue-950/40 p-2.5 rounded border border-blue-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Splitting a river into two streams.</em> Instead of following 1 narrow trail down a mountain, the river splits to explore two valleys at once.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Creates a superposition state (1/√2 |0⟩ + 1/√2 |1⟩).<br />
                    🤖 <strong>Marvis Agent:</strong> Spawns parallel reasoning branches to test multiple hypotheses concurrently.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Branch Factor +1
                </div>
              </Panel>

              {/* 2. X Gate */}
              <Panel accent="red" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-red-400 font-bold text-sm flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4" /> Pauli-X (X) Gate
                    </span>
                    <Badge color="red">Bit-Flip</Badge>
                  </div>
                  <div className="text-xs text-red-300 bg-red-950/40 p-2.5 rounded border border-red-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Flipping a light switch to "Skeptic Mode".</em> Turning a "Yes Man" into an active adversary who tries to disprove the lead theory.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Bit-flip (|0⟩ ↔ |1⟩).<br />
                    🤖 <strong>Marvis Agent:</strong> Forces an Adversarial stance ("challenge and invert"), starting at 0.35 confidence.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Stance = Adversarial (0.35)
                </div>
              </Panel>

              {/* 3. Y Gate */}
              <Panel accent="red" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-red-300 font-bold text-sm flex items-center gap-2">
                      <EyeOff className="w-4 h-4" /> Pauli-Y (Y) Gate
                    </span>
                    <Badge color="red">Reframe</Badge>
                  </div>
                  <div className="text-xs text-red-300 bg-red-950/40 p-2.5 rounded border border-red-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Funhouse mirror.</em> Instead of just saying "No", it turns your perspective upside down by assuming the exact opposite premise is true.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Combined bit & phase flip.<br />
                    🤖 <strong>Marvis Agent:</strong> Reframes the prompt ("assume opposite premise and reconsider").
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Stance = Reframe
                </div>
              </Panel>

              {/* 4. Z Gate */}
              <Panel accent="amber" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-300 font-bold text-sm flex items-center gap-2">
                      <Waves className="w-4 h-4" /> Pauli-Z (Z) Gate
                    </span>
                    <Badge color="amber">Phase-Flip</Badge>
                  </div>
                  <div className="text-xs text-amber-300 bg-amber-950/40 p-2.5 rounded border border-amber-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Putting on pessimistic glasses.</em> Good news doesn't excite you—every clue that usually builds confidence is treated with suspicion.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Phase-flip (flips state sign).<br />
                    🤖 <strong>Marvis Agent:</strong> Flips confidence delta sign (polarity = -1) so positive evidence decreases confidence for a skeptic.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Polarity = -1 (Inverted Delta)
                </div>
              </Panel>

              {/* 5. RX Gate */}
              <Panel accent="blue" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-blue-300 font-bold text-sm flex items-center gap-2">
                      <Sliders className="w-4 h-4" /> RX(θ) Rotation
                    </span>
                    <Badge color="blue">Breadth</Badge>
                  </div>
                  <div className="text-xs text-blue-300 bg-blue-950/40 p-2.5 rounded border border-blue-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Casting a wider fishing net.</em> Spreading out your search to catch secondary possibilities you might have missed.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> X-axis Bloch sphere rotation.<br />
                    🤖 <strong>Marvis Agent:</strong> Spawns an extra hypothesis branch at a slightly lower starting confidence.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: +1 RX-widened Branch
                </div>
              </Panel>

              {/* 6. RY Gate */}
              <Panel accent="teal" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-teal-400 font-bold text-sm flex items-center gap-2">
                      <Sliders className="w-4 h-4" /> RY(θ) Rotation
                    </span>
                    <Badge color="gray">Intensity</Badge>
                  </div>
                  <div className="text-xs text-teal-300 bg-teal-950/40 p-2.5 rounded border border-teal-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Volume dial for belief.</em> Turning up a dial to increase how strongly an agent believes their hypothesis.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Y-axis Bloch sphere rotation (angle θ).<br />
                    🤖 <strong>Marvis Agent:</strong> Adds +0.2 * θ directly to lane belief confidence.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Confidence +0.2 * θ
                </div>
              </Panel>

              {/* 7. RZ Gate */}
              <Panel accent="purple" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-purple-300 font-bold text-sm flex items-center gap-2">
                      <Sliders className="w-4 h-4" /> RZ(θ) Rotation
                    </span>
                    <Badge color="purple">Bias Dial</Badge>
                  </div>
                  <div className="text-xs text-purple-300 bg-purple-950/40 p-2.5 rounded border border-purple-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Sliding weight on a balance scale.</em> Shifting a sliding weight left or right to bias an agent toward optimism or doubt.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Z-axis Bloch sphere rotation.<br />
                    🤖 <strong>Marvis Agent:</strong> Applies signed confidence bias ((θ - 0.5) * 2).
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Bias range [-1.0 ... +1.0]
                </div>
              </Panel>

              {/* 8. S / T Phase Gates */}
              <Panel accent="teal" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-teal-300 font-bold text-sm flex items-center gap-2">
                      <Sparkles className="w-4 h-4" /> S / T (SDG / TDG) Phase
                    </span>
                    <Badge color="gray">Micro-Nudges</Badge>
                  </div>
                  <div className="text-xs text-teal-300 bg-teal-950/40 p-2.5 rounded border border-teal-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Tapping the gas pedal lightly.</em> Making small, subtle adjustments to belief without slamming on the brakes.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Fixed phase shifts (π/2, π/4).<br />
                    🤖 <strong>Marvis Agent:</strong> Light confidence nudges (S=+0.25, T=+0.125, SDG=-0.25, TDG=-0.125).
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Fixed Confidence Nudges
                </div>
              </Panel>

              {/* 9. CNOT Gate */}
              <Panel accent="green" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-green-400 font-bold text-sm flex items-center gap-2">
                      <GitMerge className="w-4 h-4" /> CNOT Entanglement
                    </span>
                    <Badge color="green">1-Way Coupling</Badge>
                  </div>
                  <div className="text-xs text-green-300 bg-green-950/40 p-2.5 rounded border border-green-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>One-way walkie-talkie broadcast.</em> Agent A finds a clue and radios Agent B, but Agent B doesn't radio back.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Controlled-NOT directional entanglement.<br />
                    🤖 <strong>Marvis Agent:</strong> Target lane absorbs control lane's evidence (control lane unaffected).
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: q0 -&gt; q1 Evidence Fusion
                </div>
              </Panel>

              {/* 10. CZ Gate */}
              <Panel accent="green" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-green-300 font-bold text-sm flex items-center gap-2">
                      <GitMerge className="w-4 h-4" /> CZ Entanglement
                    </span>
                    <Badge color="green">2-Way Sync</Badge>
                  </div>
                  <div className="text-xs text-green-300 bg-green-950/40 p-2.5 rounded border border-green-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Two-way whiteboard session.</em> Two agents sit in the same room sharing clues and mutually reinforcing each other.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Controlled-Phase symmetric entanglement.<br />
                    🤖 <strong>Marvis Agent:</strong> Both lanes absorb each other's evidence mutually.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: q0 &lt;-&gt; q1 Mutual Reinforcement
                </div>
              </Panel>

              {/* 11. SWAP Gate */}
              <Panel accent="blue" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-blue-400 font-bold text-sm flex items-center gap-2">
                      <ArrowRightLeft className="w-4 h-4" /> SWAP Gate
                    </span>
                    <Badge color="blue">Persona Swap</Badge>
                  </div>
                  <div className="text-xs text-blue-300 bg-blue-950/40 p-2.5 rounded border border-blue-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Tag-team wrestling swap.</em> Persona A steps out of the ring and Persona B steps in mid-match to take over that lane's tasks.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Exchanges state vectors of two qubits.<br />
                    🤖 <strong>Marvis Agent:</strong> Exchanges persona bindings between two lanes mid-circuit.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: q0 &harr; q1 Persona Reassignment
                </div>
              </Panel>

              {/* 12. BARRIER Gate */}
              <Panel accent="gray" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-300 font-bold text-sm flex items-center gap-2">
                      <PauseOctagon className="w-4 h-4" /> BARRIER Gate
                    </span>
                    <Badge color="gray">Checkpoint</Badge>
                  </div>
                  <div className="text-xs text-gray-300 bg-gray-900/80 p-2.5 rounded border border-gray-700">
                    <strong>💡 Everyday Metaphor:</strong> <em>Pit stop freeze.</em> All race cars pull into the pit lane at the exact same moment to record stats before driving on.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Quantum register synchronization barrier.<br />
                    🤖 <strong>Marvis Agent:</strong> Takes a timeline snapshot without altering confidence or state.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Column Snapshot (No State Mutation)
                </div>
              </Panel>

              {/* 13. MEASURE Gate */}
              <Panel accent="purple" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-purple-300 font-bold text-sm flex items-center gap-2">
                      <CheckCircle className="w-4 h-4" /> MEASURE Gate
                    </span>
                    <Badge color="purple">HITL Collapse</Badge>
                  </div>
                  <div className="text-xs text-purple-300 bg-purple-950/40 p-2.5 rounded border border-purple-800/40">
                    <strong>💡 Everyday Metaphor:</strong> <em>Jury verdict vote.</em> Stopping all brainstorm debate, reviewing all evidence, and locking in the single winning verdict.
                  </div>
                  <p className="text-xs text-gray-300">
                    ⚛️ <strong>Quantum Physics:</strong> Wavefunction collapse upon measurement.<br />
                    🤖 <strong>Marvis Agent:</strong> Human-in-the-Loop (HITL) checkpoint. Pauses run and lets human pick 1 winning branch.
                  </p>
                </div>
                <div className="text-[11px] text-gray-400 bg-gray-900/60 p-2 rounded border border-gray-800 font-mono">
                  Effect: Collapse N Branches -&gt; 1 Winner
                </div>
              </Panel>
            </div>
          </div>

          <Panel accent="gray" className="space-y-2">
            <div className="flex items-center gap-2 text-gray-200 font-semibold text-sm">
              <Repeat className="w-4 h-4 text-purple-300" /> Execution Pipeline: Column by Column
            </div>
            <p className="text-xs text-gray-300">
              Just like a quantum circuit processes columns left-to-right, Marvis evaluates reasoning in ordered time steps: 
              <strong> Superposition → Rotations → Entanglement Coupling → Synchronization Barrier → Human Measurement</strong>.
              Try the <em>Interactive Circuit Lab</em> tab above to step through a live simulation!
            </p>
          </Panel>
        </div>
      )}

      {/* TAB 2: INTERACTIVE SIMULATOR (ZERO GEMINI API DEPENDENCY) */}
      {activeTab === 'interactive' && (
        <div className="space-y-6">
          {/* Column Stepper -- mirrors circuit_runner.py's column-by-column loop */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {STEPS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => jumpToStep(s.id)}
                  disabled={!!collapsedBranch}
                  title={s.hint}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-all ${
                    step === s.id
                      ? 'bg-purple-600 border-purple-500 text-white'
                      : step > s.id
                        ? 'bg-purple-500/10 border-purple-500/30 text-purple-300'
                        : 'bg-gray-800/50 border-gray-700 text-gray-500'
                  }`}
                >
                  {s.id}. {s.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button onClick={nextStep} disabled={!canAdvance} className="text-xs">
                Next Column ▶
              </Button>
              <Button onClick={resetSim} className="text-xs">
                <RefreshCw className="w-3.5 h-3.5 inline mr-1" /> Reset Simulation
              </Button>
            </div>
          </div>
          <p className="text-[11px] text-gray-500 -mt-3">
            {STEPS[step].hint} -- gates from later columns are greyed out until you advance, just like a real circuit
            only applies a column's gates once execution reaches it.
          </p>

          {/* Controls Bar -- only the current column's controls are enabled */}
          <div className="p-4 bg-gray-900/80 rounded-xl border border-gray-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-gray-200 flex items-center gap-2">
                <Play className="w-4 h-4 text-green-400" /> Column {step}: {STEPS[step].label}
              </div>
            </div>

            {step === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <button
                  onClick={() => setHasSuperposition(!hasSuperposition)}
                  disabled={!!collapsedBranch}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    hasSuperposition
                      ? 'bg-blue-500/20 border-blue-500/50 text-blue-200'
                      : 'bg-gray-800/50 border-gray-700 text-gray-400'
                  }`}
                >
                  <div className="font-semibold">H Gate (Superposition, q0)</div>
                  <div className="text-[10px] opacity-80">{hasSuperposition ? 'Enabled (2 branches)' : 'Disabled (1 branch)'}</div>
                </button>

                <div className="p-2.5 bg-gray-800/50 border border-gray-700 rounded-lg space-y-1.5">
                  <div className="font-semibold text-gray-200">Stance gate (q1)</div>
                  <div className="flex gap-1.5">
                    {(['none', 'X', 'Y', 'Z'] as StanceGate[]).map((g) => (
                      <button
                        key={g}
                        onClick={() => setStanceGate(g)}
                        disabled={!!collapsedBranch}
                        className={`flex-1 px-2 py-1 rounded border text-[11px] ${
                          stanceGate === g
                            ? 'bg-red-500/20 border-red-500/50 text-red-200'
                            : 'bg-gray-900 border-gray-700 text-gray-400'
                        }`}
                      >
                        {g === 'none' ? 'None' : g}
                      </button>
                    ))}
                  </div>
                  <div className="text-[10px] text-gray-500">
                    {stanceGate === 'none' && 'Neutral stance, confidence 0.5'}
                    {stanceGate === 'X' && 'Adversarial: "challenge and invert", confidence 0.35'}
                    {stanceGate === 'Y' && 'Adversarial reframe: "assume opposite premise", confidence 0.35'}
                    {stanceGate === 'Z' && 'Skeptic polarity: confidence deltas invert sign from here on'}
                  </div>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <button
                  onClick={() => setRxWiden(!rxWiden)}
                  disabled={!!collapsedBranch || !hasSuperposition}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    rxWiden
                      ? 'bg-blue-500/20 border-blue-500/50 text-blue-200'
                      : 'bg-gray-800/50 border-gray-700 text-gray-400'
                  }`}
                >
                  <div className="font-semibold">RX (Widen breadth, q0)</div>
                  <div className="text-[10px] opacity-80">
                    {hasSuperposition ? (rxWiden ? '+1 branch spawned' : 'Off') : 'Needs H enabled first'}
                  </div>
                </button>

                <div className="p-2.5 bg-gray-800/50 border border-gray-700 rounded-lg space-y-1">
                  <div className="font-semibold text-gray-200">RY Angle θ = {ryAngle.toFixed(2)} (q0)</div>
                  <input
                    type="range" min="0" max="1" step="0.05" value={ryAngle}
                    onChange={(e) => setRyAngle(parseFloat(e.target.value))}
                    disabled={!!collapsedBranch}
                    className="w-full h-1 bg-gray-700 rounded appearance-none cursor-pointer"
                  />
                </div>

                <div className="p-2.5 bg-gray-800/50 border border-gray-700 rounded-lg space-y-1">
                  <div className="font-semibold text-gray-200">
                    RZ Angle θ = {rzBias.toFixed(2)} (q1, bias {((rzBias - 0.5) * 2).toFixed(2)})
                  </div>
                  <input
                    type="range" min="0" max="1" step="0.05" value={rzBias}
                    onChange={(e) => setRzBias(parseFloat(e.target.value))}
                    disabled={!!collapsedBranch}
                    className="w-full h-1 bg-gray-700 rounded appearance-none cursor-pointer"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="flex flex-wrap gap-2 text-xs">
                {(['none', 'CNOT', 'CZ', 'SWAP'] as CouplingGate[]).map((g) => (
                  <button
                    key={g}
                    onClick={() => setCouplingGate(g)}
                    disabled={!!collapsedBranch}
                    className={`px-3 py-2 rounded-lg border text-left transition-all ${
                      couplingGate === g
                        ? 'bg-green-500/20 border-green-400/50 text-green-200'
                        : 'bg-gray-800/50 border-gray-700 text-gray-400'
                    }`}
                  >
                    <div className="font-semibold">{g === 'none' ? 'No coupling' : g}</div>
                    <div className="text-[10px] opacity-80">
                      {g === 'none' && 'Lanes stay isolated'}
                      {g === 'CNOT' && 'q0 -> q1 only'}
                      {g === 'CZ' && 'q0 <-> q1 both ways'}
                      {g === 'SWAP' && 'exchange persona bindings'}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {step === 3 && (
              <div className="text-xs text-gray-400 flex items-center gap-2">
                <PauseOctagon className="w-4 h-4 text-gray-300" />
                BARRIER reached -- a timeline snapshot was taken for every branch with no confidence change. This is
                purely a checkpoint: advance to Measure when ready to collapse.
              </div>
            )}

            {step === 4 && (
              <div className="text-xs text-gray-400 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-purple-300" />
                MEASURE reached -- pick a branch below to collapse the wavefunction.
              </div>
            )}
          </div>

          {/* Live Branch Visualizer */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-gray-200">
                Active Reasoning Superposition ({branches.length} {branches.length === 1 ? 'branch' : 'branches'})
              </h4>
              {collapsedBranch && (
                <Badge color="purple">State Collapsed by HITL</Badge>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {branches.map((b) => (
                <Panel
                  key={b.id}
                  accent={b.stance === 'adversarial' ? 'red' : b.stance === 'skeptic' ? 'amber' : 'purple'}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge color="gray">q{b.lane}</Badge>
                      <span className="font-semibold text-sm text-gray-100">{b.persona}</span>
                    </div>
                    <div className="flex gap-1">
                      {b.polarity === -1 && <Badge color="amber">skeptic polarity</Badge>}
                      <Badge color={b.stance === 'adversarial' ? 'red' : b.stance === 'skeptic' ? 'amber' : 'green'}>
                        {b.stance}
                      </Badge>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-gray-400 mb-1">Hypothesis Path</div>
                    <div className="text-xs text-gray-200 font-mono bg-gray-900/60 p-2 rounded border border-gray-800">
                      {b.hypothesis}
                    </div>
                  </div>

                  {/* Confidence Bar */}
                  <div>
                    <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                      <span>Belief Confidence</span>
                      <span className="font-semibold text-purple-300">{(b.confidence * 100).toFixed(0)}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          b.stance === 'adversarial' ? 'bg-red-500' : b.stance === 'skeptic' ? 'bg-amber-500' : 'bg-purple-500'
                        }`}
                        style={{ width: `${b.confidence * 100}%` }}
                      />
                    </div>
                  </div>

                  {/* Evidence Trail */}
                  <div>
                    <div className="text-[11px] text-gray-400 mb-1">Evidence Trail (accumulated so far)</div>
                    <div className="flex flex-wrap gap-1">
                      {b.evidence.map((ev, i) => (
                        <span key={i} className="text-[10px] bg-gray-800 text-gray-300 px-2 py-0.5 rounded font-mono">
                          {ev}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* MEASURE HITL Action -- only available once execution reaches the Measure column */}
                  {!collapsedBranch && step === STEPS.length - 1 && (
                    <Button
                      onClick={() => setCollapsedBranch(b.id)}
                      className="w-full text-xs mt-2"
                      variant="primary"
                    >
                      <CheckCircle className="w-3.5 h-3.5 inline mr-1" /> Collapse Wavefunction to This Branch (MEASURE)
                    </Button>
                  )}
                </Panel>
              ))}
            </div>
            {!collapsedBranch && step < STEPS.length - 1 && (
              <p className="text-[11px] text-gray-500">
                {branches.length} branch(es) still in superposition -- advance to column{' '}
                {STEPS.length - 1} (Measure) to collapse.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default QuantumPrimerDemo;
