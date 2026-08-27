import React, { useState, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, Line } from '@react-three/drei';
import * as THREE from 'three';
import {
  Zap,
  Activity,
  RotateCcw,
  Info,
  Maximize2,
  Minimize2,
  Compass
} from 'lucide-react';

// Complex number helper
interface Complex {
  r: number; // real
  i: number; // imaginary
}

function cMul(a: Complex, b: Complex): Complex {
  return {
    r: a.r * b.r - a.i * b.i,
    i: a.r * b.i + a.i * b.r,
  };
}

function cAdd(a: Complex, b: Complex): Complex {
  return { r: a.r + b.r, i: a.i + b.i };
}

function cScale(c: Complex, s: number): Complex {
  return { r: c.r * s, i: c.i * s };
}

function cAbs2(c: Complex): number {
  return c.r * c.r + c.i * c.i;
}

// 2x2 Matrix application
type Matrix2x2 = [[Complex, Complex], [Complex, Complex]];

function applyGate(matrix: Matrix2x2, alpha: Complex, beta: Complex): [Complex, Complex] {
  const newAlpha = cAdd(cMul(matrix[0][0], alpha), cMul(matrix[0][1], beta));
  const newBeta = cAdd(cMul(matrix[1][0], alpha), cMul(matrix[1][1], beta));

  // Normalize
  const norm = Math.sqrt(cAbs2(newAlpha) + cAbs2(newBeta));
  if (norm === 0) return [{ r: 1, i: 0 }, { r: 0, i: 0 }];
  return [
    cScale(newAlpha, 1 / norm),
    cScale(newBeta, 1 / norm),
  ];
}

const SQRT1_2 = 1 / Math.SQRT2;

const GATES: Record<string, { label: string; name: string; matrix: Matrix2x2; description: string }> = {
  H: {
    label: 'H',
    name: 'Hadamard',
    description: 'Creates superposition state (|0⟩ + |1⟩)/√2',
    matrix: [
      [{ r: SQRT1_2, i: 0 }, { r: SQRT1_2, i: 0 }],
      [{ r: SQRT1_2, i: 0 }, { r: -SQRT1_2, i: 0 }],
    ],
  },
  X: {
    label: 'X',
    name: 'Pauli-X (NOT)',
    description: 'Bit-flip gate: maps |0⟩ to |1⟩ and |1⟩ to |0⟩',
    matrix: [
      [{ r: 0, i: 0 }, { r: 1, i: 0 }],
      [{ r: 1, i: 0 }, { r: 0, i: 0 }],
    ],
  },
  Y: {
    label: 'Y',
    name: 'Pauli-Y',
    description: 'Bit and phase flip with i factor',
    matrix: [
      [{ r: 0, i: 0 }, { r: 0, i: -1 }],
      [{ r: 0, i: 1 }, { r: 0, i: 0 }],
    ],
  },
  Z: {
    label: 'Z',
    name: 'Pauli-Z',
    description: 'Phase-flip gate: leaves |0⟩ unchanged, negates |1⟩',
    matrix: [
      [{ r: 1, i: 0 }, { r: 0, i: 0 }],
      [{ r: 0, i: 0 }, { r: -1, i: 0 }],
    ],
  },
  S: {
    label: 'S',
    name: 'Phase (π/2)',
    description: 'Quarter-turn phase gate (√Z)',
    matrix: [
      [{ r: 1, i: 0 }, { r: 0, i: 0 }],
      [{ r: 0, i: 0 }, { r: 0, i: 1 }],
    ],
  },
  T: {
    label: 'T',
    name: 'π/8 (π/4 Phase)',
    description: 'Eighth-turn phase gate (∜Z)',
    matrix: [
      [{ r: 1, i: 0 }, { r: 0, i: 0 }],
      [{ r: 0, i: 0 }, { r: SQRT1_2, i: SQRT1_2 }],
    ],
  },
};

interface SphereGeometryProps {
  blochVector: [number, number, number];
}

function BlochSphereVisualizer({ blochVector }: SphereGeometryProps) {
  const [bx, by, bz] = blochVector;
  // Map bloch coords (rx, ry, rz) to Three.js coordinates:
  // In physics: Z is vertical (|0> at top, |1> at bottom).
  // In Three.js: Y is up. So Y_3d = bz, X_3d = bx, Z_3d = by.
  const targetPos = useMemo(() => new THREE.Vector3(bx * 2, bz * 2, by * 2), [bx, by, bz]);
  const vectorRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3(0, 2, 0));

  useFrame((_, delta) => {
    currentPos.current.lerp(targetPos, Math.min(1, delta * 8));
    if (vectorRef.current) {
      vectorRef.current.position.set(0, 0, 0);
    }
  });

  // Equator circle points
  const equatorPoints = useMemo(() => {
    const points: [number, number, number][] = [];
    const segments = 64;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push([Math.cos(theta) * 2, 0, Math.sin(theta) * 2]);
    }
    return points;
  }, []);

  // Meridian circles (X-Z & Y-Z planes)
  const meridianXZPoints = useMemo(() => {
    const points: [number, number, number][] = [];
    const segments = 64;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push([Math.cos(theta) * 2, Math.sin(theta) * 2, 0]);
    }
    return points;
  }, []);

  const meridianYZPoints = useMemo(() => {
    const points: [number, number, number][] = [];
    const segments = 64;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push([0, Math.sin(theta) * 2, Math.cos(theta) * 2]);
    }
    return points;
  }, []);

  return (
    <group>
      {/* Semi-transparent Main Bloch Sphere */}
      <mesh>
        <sphereGeometry args={[2, 48, 48]} />
        <meshStandardMaterial
          color="#06b6d4"
          transparent
          opacity={0.12}
          roughness={0.2}
          metalness={0.1}
          wireframe={false}
          depthWrite={false}
        />
      </mesh>

      {/* Wireframe outer overlay */}
      <mesh>
        <sphereGeometry args={[2.001, 24, 24]} />
        <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.18} />
      </mesh>

      {/* Equator & Meridian Guide Rings */}
      <Line points={equatorPoints} color="#0284c7" lineWidth={1.5} dashed={false} />
      <Line points={meridianXZPoints} color="#64748b" lineWidth={1} dashed dashSize={0.1} />
      <Line points={meridianYZPoints} color="#64748b" lineWidth={1} dashed dashSize={0.1} />

      {/* Coordinate Axes */}
      {/* Z-Axis (Up/Down: |0> / |1>) */}
      <Line points={[[0, -2.6, 0], [0, 2.6, 0]]} color="#3b82f6" lineWidth={2.5} />
      <Text position={[0, 2.9, 0]} fontSize={0.3} color="#60a5fa" anchorX="center" anchorY="middle">
        |0⟩ (+z)
      </Text>
      <Text position={[0, -2.9, 0]} fontSize={0.3} color="#60a5fa" anchorX="center" anchorY="middle">
        |1⟩ (-z)
      </Text>

      {/* X-Axis (+X / -X: |+> / |->) */}
      <Line points={[[-2.6, 0, 0], [2.6, 0, 0]]} color="#ef4444" lineWidth={2} />
      <Text position={[2.9, 0, 0]} fontSize={0.26} color="#f87171" anchorX="center" anchorY="middle">
        |+⟩ (+x)
      </Text>
      <Text position={[-2.9, 0, 0]} fontSize={0.26} color="#f87171" anchorX="center" anchorY="middle">
        |-⟩ (-x)
      </Text>

      {/* Y-Axis (+Y / -Y: |+i> / |-i>) */}
      <Line points={[[0, 0, -2.6], [0, 0, 2.6]]} color="#10b981" lineWidth={2} />
      <Text position={[0, 0, 2.9]} fontSize={0.26} color="#34d399" anchorX="center" anchorY="middle">
        |+i⟩ (+y)
      </Text>
      <Text position={[0, 0, -2.9]} fontSize={0.26} color="#34d399" anchorX="center" anchorY="middle">
        |-i⟩ (-y)
      </Text>

      {/* State Vector Arrow Line */}
      <Line
        points={[[0, 0, 0], [currentPos.current.x, currentPos.current.y, currentPos.current.z]]}
        color="#fbbf24"
        lineWidth={4.5}
      />

      {/* State Vector Head / Tip */}
      <mesh position={[currentPos.current.x, currentPos.current.y, currentPos.current.z]}>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshStandardMaterial color="#f59e0b" emissive="#fbbf24" emissiveIntensity={0.8} />
      </mesh>

      {/* Dotted projection to Equator */}
      <Line
        points={[
          [currentPos.current.x, currentPos.current.y, currentPos.current.z],
          [currentPos.current.x, 0, currentPos.current.z],
        ]}
        color="#fbbf24"
        lineWidth={1}
        dashed
        dashScale={5}
      />
      <Line
        points={[
          [0, 0, 0],
          [currentPos.current.x, 0, currentPos.current.z],
        ]}
        color="#e2e8f0"
        lineWidth={1}
        dashed
        dashScale={5}
      />
    </group>
  );
}

interface QuantumBlochSphereProps {
  initialTheta?: number;
  initialPhi?: number;
}

export const QuantumBlochSphere: React.FC<QuantumBlochSphereProps> = ({
  initialTheta,
  initialPhi,
}) => {
  const [alpha, setAlpha] = useState<Complex>(() => {
    if (typeof initialTheta === 'number') {
      return { r: Math.cos(initialTheta / 2), i: 0 };
    }
    return { r: 1, i: 0 };
  });
  const [beta, setBeta] = useState<Complex>(() => {
    if (typeof initialTheta === 'number') {
      const phi = initialPhi ?? 0;
      const s = Math.sin(initialTheta / 2);
      return { r: s * Math.cos(phi), i: s * Math.sin(phi) };
    }
    return { r: 0, i: 0 };
  });
  const [history, setHistory] = useState<string[]>(['Init |0⟩']);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Compute Bloch Vector (rx, ry, rz)
  const { rx, ry, rz, theta, phi, prob0, prob1 } = useMemo(() => {
    const realPart = alpha.r * beta.r + alpha.i * beta.i;
    const imagPart = alpha.r * beta.i - alpha.i * beta.r;

    const x = 2 * realPart;
    const y = 2 * imagPart;
    const z = cAbs2(alpha) - cAbs2(beta);

    const clampedZ = Math.max(-1, Math.min(1, z));
    const th = Math.acos(clampedZ);

    let ph = Math.atan2(y, x);
    if (ph < 0) ph += 2 * Math.PI;

    return {
      rx: x,
      ry: y,
      rz: z,
      theta: th,
      phi: ph,
      prob0: cAbs2(alpha),
      prob1: cAbs2(beta),
    };
  }, [alpha, beta]);

  const applyNamedGate = (gateKey: string) => {
    const gate = GATES[gateKey];
    if (!gate) return;
    const [nextAlpha, nextBeta] = applyGate(gate.matrix, alpha, beta);
    setAlpha(nextAlpha);
    setBeta(nextBeta);
    setHistory((prev) => [gate.label, ...prev.slice(0, 7)]);
  };

  const handleReset = () => {
    setAlpha({ r: 1, i: 0 });
    setBeta({ r: 0, i: 0 });
    setHistory(['Reset |0⟩']);
  };

  const formatComplex = (c: Complex) => {
    const r = c.r.toFixed(3);
    const i = Math.abs(c.i).toFixed(3);
    if (Math.abs(c.i) < 0.001) return r;
    if (Math.abs(c.r) < 0.001) return `${c.i < 0 ? '-' : ''}${i}i`;
    return `${r} ${c.i >= 0 ? '+' : '-'} ${i}i`;
  };

  return (
    <div className={`flex flex-col bg-slate-950 text-slate-100 rounded-xl border border-slate-800 shadow-2xl overflow-hidden ${isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'w-full h-[680px]'}`}>
      {/* Header Bar */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 backdrop-blur">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-slate-100 flex items-center gap-2">
              Bloch Sphere 3D Visualizer
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
                Single-Qubit State
              </span>
            </h2>
            <p className="text-xs text-slate-400">Real-time geometric representation of pure quantum state vector</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 transition-colors border border-slate-700 cursor-pointer"
            title="Reset to |0⟩"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset |0⟩
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors border border-slate-700 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* 3D Canvas Viewport */}
        <div className="flex-1 relative h-full bg-slate-950">
          <Canvas
            camera={{ position: [3.8, 2.5, 4.2], fov: 48 }}
            className="w-full h-full cursor-grab active:cursor-grabbing"
          >
            <ambientLight intensity={0.7} />
            <pointLight position={[10, 10, 10]} intensity={1.2} />
            <pointLight position={[-10, -10, -10]} intensity={0.4} color="#06b6d4" />
            <directionalLight position={[0, 5, 5]} intensity={0.8} />

            <BlochSphereVisualizer blochVector={[rx, ry, rz]} />

            <OrbitControls
              enablePan={true}
              enableZoom={true}
              enableRotate={true}
              minDistance={2.5}
              maxDistance={12}
            />
          </Canvas>

          {/* Quick HUD Overlay */}
          <div className="absolute top-3 left-3 bg-slate-900/80 backdrop-blur-md p-3 rounded-lg border border-slate-800/80 text-xs space-y-1.5 shadow-lg pointer-events-none font-mono">
            <div className="text-cyan-400 font-semibold flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              <span>State Vector |ψ⟩</span>
            </div>
            <div className="text-slate-300">
              α = {formatComplex(alpha)}
            </div>
            <div className="text-slate-300">
              β = {formatComplex(beta)}
            </div>
            <div className="pt-1 text-[11px] text-slate-400 border-t border-slate-800 flex gap-3">
              <span>θ: {(theta * (180 / Math.PI)).toFixed(1)}°</span>
              <span>φ: {(phi * (180 / Math.PI)).toFixed(1)}°</span>
            </div>
          </div>

          {/* Gate History Pill Bar */}
          <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-xs">
            <span className="text-slate-400 text-[11px] mr-1">History:</span>
            {history.map((step, idx) => (
              <span
                key={idx}
                className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                  idx === 0
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-semibold'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {step}
              </span>
            ))}
          </div>
        </div>

        {/* Control Panel Sidebar */}
        <div className="w-full lg:w-80 bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 p-4 flex flex-col space-y-4 overflow-y-auto">
          {/* Gate Operators */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Quantum Logic Gates
            </label>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(GATES).map(([key, gate]) => (
                <button
                  key={key}
                  onClick={() => applyNamedGate(key)}
                  className="flex flex-col items-center justify-center p-2.5 rounded-lg bg-slate-800 hover:bg-cyan-950/50 hover:border-cyan-500/50 border border-slate-700 text-slate-200 transition-all duration-150 active:scale-95 group cursor-pointer"
                >
                  <span className="text-base font-bold font-mono text-cyan-400 group-hover:scale-110 transition-transform">
                    {gate.label}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5 truncate w-full text-center">
                    {gate.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Probability Distribution */}
          <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800/80 space-y-3">
            <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
              <span>Measurement Probabilities</span>
              <span className="text-[10px] font-mono text-slate-500">Born Rule</span>
            </h4>

            {/* |0> probability */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-blue-400 font-semibold">P(|0⟩)</span>
                <span className="text-slate-300">{(prob0 * 100).toFixed(1)}%</span>
              </div>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-blue-500 h-full transition-all duration-300 rounded-full shadow-sm"
                  style={{ width: `${Math.max(0, Math.min(100, prob0 * 100))}%` }}
                />
              </div>
            </div>

            {/* |1> probability */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-amber-400 font-semibold">P(|1⟩)</span>
                <span className="text-slate-300">{(prob1 * 100).toFixed(1)}%</span>
              </div>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-amber-500 h-full transition-all duration-300 rounded-full shadow-sm"
                  style={{ width: `${Math.max(0, Math.min(100, prob1 * 100))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Bloch Coordinates Matrix */}
          <div className="bg-slate-950/60 p-3.5 rounded-lg border border-slate-800/80 space-y-2 text-xs font-mono">
            <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider font-sans">
              Bloch Vector Coordinates
            </h4>
            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="p-2 rounded bg-slate-900 border border-slate-800">
                <div className="text-red-400 text-[10px] uppercase font-bold">X (r_x)</div>
                <div className="text-slate-200 mt-0.5">{rx.toFixed(3)}</div>
              </div>
              <div className="p-2 rounded bg-slate-900 border border-slate-800">
                <div className="text-emerald-400 text-[10px] uppercase font-bold">Y (r_y)</div>
                <div className="text-slate-200 mt-0.5">{ry.toFixed(3)}</div>
              </div>
              <div className="p-2 rounded bg-slate-900 border border-slate-800">
                <div className="text-blue-400 text-[10px] uppercase font-bold">Z (r_z)</div>
                <div className="text-slate-200 mt-0.5">{rz.toFixed(3)}</div>
              </div>
            </div>
          </div>

          {/* Theoretical Note */}
          <div className="p-3 rounded-lg bg-blue-950/30 border border-blue-900/40 text-[11px] text-blue-300/80 flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <span>
              State |ψ⟩ = cos(θ/2)|0⟩ + e^(iφ)sin(θ/2)|1⟩. Drag to rotate canvas.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuantumBlochSphere;
