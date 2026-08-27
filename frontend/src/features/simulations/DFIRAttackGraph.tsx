import React, { useState, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, Line } from '@react-three/drei';
import * as THREE from 'three';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Server,
  Monitor,
  Database,
  Globe,
  Play,
  RotateCcw,
  AlertTriangle,
  Unlock,
  Maximize2,
  Minimize2,
  Terminal
} from 'lucide-react';

export type HostStatus = 'clean' | 'recon' | 'compromised' | 'isolated';
export type HostRole = 'firewall' | 'domain_controller' | 'workstation' | 'db_server' | 'web_gateway';

export interface NetworkHost {
  id: string;
  name: string;
  role: HostRole;
  ip: string;
  os: string;
  position: [number, number, number];
  status: HostStatus;
  riskScore: number;
  cves: string[];
  lastActivity: string;
  isolationReason?: string;
}

export interface NetworkLink {
  id: string;
  source: string;
  target: string;
  protocol: string;
  port: number;
  isMalicious?: boolean;
}

const INITIAL_HOSTS: NetworkHost[] = [
  {
    id: 'fw-01',
    name: 'Edge Firewall (PaloAlto)',
    role: 'firewall',
    ip: '198.51.100.1',
    os: 'PAN-OS 11.0',
    position: [0, 2.5, 0],
    status: 'clean',
    riskScore: 12,
    cves: [],
    lastActivity: 'Ingress traffic filtered (Drop 42 pkt/s)',
  },
  {
    id: 'web-01',
    name: 'DMZ Web App (Nginx)',
    role: 'web_gateway',
    ip: '10.0.1.10',
    os: 'Ubuntu 22.04 LTS',
    position: [-2.5, 1.2, 1],
    status: 'compromised',
    riskScore: 92,
    cves: ['CVE-2024-21413', 'CVE-2023-44487'],
    lastActivity: 'Exploited via RCE payload (HTTP POST /api/v1/auth)',
  },
  {
    id: 'dc-01',
    name: 'Primary Domain Controller',
    role: 'domain_controller',
    ip: '10.0.10.5',
    os: 'Windows Server 2022',
    position: [2.5, 1.2, -1],
    status: 'recon',
    riskScore: 78,
    cves: ['CVE-2024-38077 (Netlogon Relay)'],
    lastActivity: 'Anomalous Kerberos Ticket Granting (TGS) requests',
  },
  {
    id: 'ws-finance',
    name: 'Finance Exec Workstation',
    role: 'workstation',
    ip: '10.0.20.14',
    os: 'Windows 11 Enterprise',
    position: [-3, -1.2, -1.5],
    status: 'compromised',
    riskScore: 96,
    cves: ['CVE-2023-38831 (WinRAR zero-day)'],
    lastActivity: 'C2 beaconing detected to 185.220.101.5:443',
  },
  {
    id: 'ws-eng',
    name: 'Dev Lead Workstation',
    role: 'workstation',
    ip: '10.0.20.45',
    os: 'macOS Sonoma 14.4',
    position: [-1, -1.8, 2],
    status: 'clean',
    riskScore: 15,
    cves: [],
    lastActivity: 'Standard SSH and Git clone traffic',
  },
  {
    id: 'db-prod',
    name: 'Core Financial PostgreSQL DB',
    role: 'db_server',
    ip: '10.0.30.50',
    os: 'Debian 12 Bookworm',
    position: [2, -1.5, 1.5],
    status: 'recon',
    riskScore: 68,
    cves: ['Brute-force password spray'],
    lastActivity: 'Port scan on TCP:5432 from 10.0.20.14',
  },
];

const INITIAL_LINKS: NetworkLink[] = [
  { id: 'l1', source: 'fw-01', target: 'web-01', protocol: 'HTTPS', port: 443 },
  { id: 'l2', source: 'fw-01', target: 'dc-01', protocol: 'LDAPS', port: 636 },
  { id: 'l3', source: 'web-01', target: 'ws-finance', protocol: 'SMB/RPC', port: 445, isMalicious: true },
  { id: 'l4', source: 'ws-finance', target: 'db-prod', protocol: 'Postgres/TCP', port: 5432, isMalicious: true },
  { id: 'l5', source: 'ws-finance', target: 'dc-01', protocol: 'Kerberos', port: 88, isMalicious: true },
  { id: 'l6', source: 'ws-eng', target: 'db-prod', protocol: 'SQL/SSL', port: 5432 },
];

function NodeMesh({
  host,
  isSelected,
  onSelect,
}: {
  host: NetworkHost;
  isSelected: boolean;
  onSelect: (host: NetworkHost) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (ringRef.current && (host.status === 'compromised' || host.status === 'recon')) {
      ringRef.current.rotation.z += delta * 1.5;
      const scale = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.15;
      ringRef.current.scale.set(scale, scale, scale);
    }
  });

  const nodeColor = useMemo(() => {
    switch (host.status) {
      case 'compromised':
        return '#ef4444'; // Red
      case 'recon':
        return '#f59e0b'; // Amber
      case 'isolated':
        return '#3b82f6'; // Blue Forcefield
      case 'clean':
      default:
        return '#10b981'; // Emerald
    }
  }, [host.status]);

  return (
    <group position={host.position}>
      {/* Selection Halo */}
      {isSelected && (
        <mesh>
          <sphereGeometry args={[0.55, 24, 24]} />
          <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.6} />
        </mesh>
      )}

      {/* Quarantined Forcefield Cage */}
      {host.status === 'isolated' && (
        <mesh>
          <sphereGeometry args={[0.65, 16, 16]} />
          <meshStandardMaterial
            color="#60a5fa"
            wireframe
            transparent
            opacity={0.7}
            emissive="#3b82f6"
            emissiveIntensity={0.5}
          />
        </mesh>
      )}

      {/* Pulsing Warning Ring for active threats */}
      {(host.status === 'compromised' || host.status === 'recon') && (
        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.45, 0.55, 32]} />
          <meshBasicMaterial
            color={host.status === 'compromised' ? '#f87171' : '#fbbf24'}
            transparent
            opacity={0.8}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Main Node Geometry */}
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(host);
        }}
      >
        {host.role === 'firewall' && <boxGeometry args={[0.6, 0.6, 0.6]} />}
        {host.role === 'domain_controller' && <octahedronGeometry args={[0.45]} />}
        {host.role === 'db_server' && <cylinderGeometry args={[0.35, 0.35, 0.6, 24]} />}
        {(host.role === 'workstation' || host.role === 'web_gateway') && (
          <sphereGeometry args={[0.35, 28, 28]} />
        )}

        <meshStandardMaterial
          color={nodeColor}
          emissive={nodeColor}
          emissiveIntensity={host.status === 'compromised' ? 0.6 : 0.2}
          roughness={0.3}
          metalness={0.7}
        />
      </mesh>

      {/* Node Label in 3D Space */}
      <Text
        position={[0, -0.65, 0]}
        fontSize={0.2}
        color={host.status === 'compromised' ? '#fca5a5' : '#cbd5e1'}
        anchorX="center"
        anchorY="top"
      >
        {host.name.split(' ')[0]}
      </Text>
    </group>
  );
}

function ConnectionEdge({
  link,
  sourceHost,
  targetHost,
}: {
  link: NetworkLink;
  sourceHost?: NetworkHost;
  targetHost?: NetworkHost;
}) {
  if (!sourceHost || !targetHost) return null;

  // If either host is isolated, the connection is broken
  const isCut = sourceHost.status === 'isolated' || targetHost.status === 'isolated';

  const lineColor = isCut
    ? '#475569'
    : link.isMalicious
    ? '#ef4444'
    : '#38bdf8';

  return (
    <group>
      <Line
        points={[sourceHost.position, targetHost.position]}
        color={lineColor}
        lineWidth={isCut ? 1 : link.isMalicious ? 2.5 : 1.5}
        dashed={isCut || link.isMalicious}
        dashSize={isCut ? 0.3 : 0.15}
        dashScale={isCut ? 3 : 5}
        opacity={isCut ? 0.3 : 0.85}
        transparent
      />
    </group>
  );
}

interface DFIRAttackGraphProps {
  initialNodes?: NetworkHost[];
}

export const DFIRAttackGraph: React.FC<DFIRAttackGraphProps> = ({ initialNodes }) => {
  const [hosts, setHosts] = useState<NetworkHost[]>(initialNodes && initialNodes.length > 0 ? initialNodes : INITIAL_HOSTS);
  const [links, setLinks] = useState<NetworkLink[]>(INITIAL_LINKS);
  const [selectedHostId, setSelectedHostId] = useState<string>('ws-finance');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [simStep, setSimStep] = useState<number>(1);
  const [logs, setLogs] = useState<string[]>([
    '[SIEM ALERT] Lateral SMB traffic detected from 10.0.20.14 -> 10.0.10.5 (Domain Controller)',
    '[EDR WARNING] Cobalt Strike Beacon payload active on ws-finance',
  ]);

  const selectedHost = useMemo(
    () => hosts.find((h) => h.id === selectedHostId) || hosts[0],
    [hosts, selectedHostId]
  );

  const toggleHostIsolation = (hostId: string) => {
    setHosts((prev) =>
      prev.map((h) => {
        if (h.id === hostId) {
          const nextStatus: HostStatus = h.status === 'isolated' ? 'compromised' : 'isolated';
          const isNowIsolated = nextStatus === 'isolated';
          const newLog = isNowIsolated
            ? `[CONTAINMENT] Host ${h.name} (${h.ip}) ISOLATED from network topology. Ingress/Egress severed.`
            : `[OVERRIDE] Host ${h.name} (${h.ip}) Quarantine lifted. Restoring network routes.`;

          setLogs((prevLogs) => [newLog, ...prevLogs.slice(0, 6)]);
          return {
            ...h,
            status: nextStatus,
            isolationReason: isNowIsolated ? 'Active C2 Beacon Containment' : undefined,
          };
        }
        return h;
      })
    );
  };

  const stepSimulation = () => {
    if (simStep === 1) {
      // Step 2: DC compromised
      setHosts((prev) =>
        prev.map((h) =>
          h.id === 'dc-01' ? { ...h, status: 'compromised', riskScore: 99 } : h
        )
      );
      setLogs((prev) => [
        '[CRITICAL] Domain Controller (10.0.10.5) compromised! Golden Ticket forged.',
        ...prev.slice(0, 6),
      ]);
      setSimStep(2);
    } else if (simStep === 2) {
      // Step 3: DB exfiltration attempt
      setHosts((prev) =>
        prev.map((h) =>
          h.id === 'db-prod' ? { ...h, status: 'compromised', riskScore: 95 } : h
        )
      );
      setLogs((prev) => [
        '[DATA BREACH] Ransomware staging & DB dump detected on db-prod!',
        ...prev.slice(0, 6),
      ]);
      setSimStep(3);
    }
  };

  const resetSimulation = () => {
    setHosts(INITIAL_HOSTS);
    setLinks(INITIAL_LINKS);
    setSimStep(1);
    setLogs(['[SIMULATION RESET] Topology restored to initial baseline state.']);
  };

  const getRoleIcon = (role: HostRole) => {
    switch (role) {
      case 'firewall':
        return <ShieldCheck className="w-4 h-4 text-emerald-400" />;
      case 'domain_controller':
        return <Server className="w-4 h-4 text-amber-400" />;
      case 'db_server':
        return <Database className="w-4 h-4 text-purple-400" />;
      case 'web_gateway':
        return <Globe className="w-4 h-4 text-cyan-400" />;
      case 'workstation':
      default:
        return <Monitor className="w-4 h-4 text-blue-400" />;
    }
  };

  return (
    <div
      className={`flex flex-col bg-slate-950 text-slate-100 rounded-xl border border-slate-800 shadow-2xl overflow-hidden ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'w-full h-[680px]'
      }`}
    >
      {/* Top Header */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 backdrop-blur">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-slate-100 flex items-center gap-2">
              DFIR 3D Attack Graph & Threat Containment
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-red-950 text-red-400 border border-red-800">
                Live Incident Response
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Interactive 3D lateral movement topology with zero-trust host isolation
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {simStep < 3 && (
            <button
              onClick={stepSimulation}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/40 text-xs font-medium transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Simulate Next Hop
            </button>
          )}
          <button
            onClick={resetSimulation}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 transition-colors border border-slate-700 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors border border-slate-700 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Graph Area */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* 3D Canvas */}
        <div className="flex-1 relative h-full bg-slate-950">
          <Canvas
            camera={{ position: [0, 3, 7], fov: 50 }}
            className="w-full h-full cursor-grab active:cursor-grabbing"
          >
            <ambientLight intensity={0.6} />
            <pointLight position={[10, 10, 10]} intensity={1} />
            <pointLight position={[-10, -5, -10]} intensity={0.5} color="#ef4444" />
            <directionalLight position={[0, 8, 4]} intensity={0.9} />

            {/* Render Network Links */}
            {links.map((link) => {
              const src = hosts.find((h) => h.id === link.source);
              const tgt = hosts.find((h) => h.id === link.target);
              return <ConnectionEdge key={link.id} link={link} sourceHost={src} targetHost={tgt} />;
            })}

            {/* Render Network Host Nodes */}
            {hosts.map((host) => (
              <NodeMesh
                key={host.id}
                host={host}
                isSelected={host.id === selectedHostId}
                onSelect={(h) => setSelectedHostId(h.id)}
              />
            ))}

            <OrbitControls enablePan={true} enableZoom={true} enableRotate={true} />
          </Canvas>

          {/* Canvas Legend */}
          <div className="absolute top-3 left-3 bg-slate-900/80 backdrop-blur-md p-2.5 rounded-lg border border-slate-800 text-[11px] space-y-1 shadow-md pointer-events-none font-mono">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
              <span className="text-slate-300">Clean / Normal</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
              <span className="text-slate-300">Recon / Probed</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block animate-pulse" />
              <span className="text-slate-300">Compromised / C2</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" />
              <span className="text-slate-300">Quarantined / Isolated</span>
            </div>
          </div>

          {/* SIEM Incident Log Stream */}
          <div className="absolute bottom-3 left-3 right-3 lg:right-96 bg-slate-900/90 backdrop-blur-md p-3 rounded-lg border border-slate-800 text-xs font-mono shadow-lg max-h-28 overflow-y-auto">
            <div className="text-[10px] text-slate-400 uppercase font-semibold flex items-center gap-1 mb-1">
              <Terminal className="w-3 h-3 text-cyan-400" />
              <span>Real-Time EDR / SIEM Alert Stream</span>
            </div>
            {logs.map((log, idx) => (
              <div
                key={idx}
                className={`truncate ${
                  log.includes('CRITICAL') || log.includes('BREACH')
                    ? 'text-red-400 font-semibold'
                    : log.includes('CONTAINMENT')
                    ? 'text-cyan-400 font-semibold'
                    : log.includes('ALERT')
                    ? 'text-amber-400'
                    : 'text-slate-300'
                }`}
              >
                {log}
              </div>
            ))}
          </div>
        </div>

        {/* Selected Host Inspector Panel */}
        <div className="w-full lg:w-96 bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 p-4 flex flex-col space-y-4 overflow-y-auto">
          {/* Host Card Header */}
          <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                {getRoleIcon(selectedHost.role)}
                <span className="text-sm font-semibold text-slate-100">{selectedHost.name}</span>
              </div>
              <span
                className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded font-semibold ${
                  selectedHost.status === 'compromised'
                    ? 'bg-red-950 text-red-400 border border-red-800'
                    : selectedHost.status === 'recon'
                    ? 'bg-amber-950 text-amber-400 border border-amber-800'
                    : selectedHost.status === 'isolated'
                    ? 'bg-blue-950 text-blue-400 border border-blue-800'
                    : 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                }`}
              >
                {selectedHost.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono text-slate-400 pt-1">
              <div>
                <span className="text-slate-500">IP:</span> {selectedHost.ip}
              </div>
              <div>
                <span className="text-slate-500">OS:</span> {selectedHost.os}
              </div>
            </div>
          </div>

          {/* Risk & Threat Score */}
          <div className="bg-slate-950/50 p-3 rounded-lg border border-slate-800/80 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-400 font-semibold uppercase">Host Risk Score</span>
              <span
                className={`font-mono font-bold ${
                  selectedHost.riskScore > 75
                    ? 'text-red-400'
                    : selectedHost.riskScore > 40
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                {selectedHost.riskScore}/100
              </span>
            </div>
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  selectedHost.riskScore > 75
                    ? 'bg-red-500'
                    : selectedHost.riskScore > 40
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${selectedHost.riskScore}%` }}
              />
            </div>
          </div>

          {/* Detected CVEs & Vulnerabilities */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              Detected Indicators & CVEs
            </label>
            {selectedHost.cves.length > 0 ? (
              <div className="space-y-1">
                {selectedHost.cves.map((cve, idx) => (
                  <div
                    key={idx}
                    className="text-xs font-mono p-2 rounded bg-red-950/30 border border-red-900/40 text-red-300"
                  >
                    {cve}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500 italic p-2 bg-slate-950/40 rounded border border-slate-800">
                No critical vulnerabilities active.
              </div>
            )}
          </div>

          {/* Last Activity Telemetry */}
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Latest EDR Telemetry
            </label>
            <div className="text-xs text-slate-300 bg-slate-950/60 p-2.5 rounded border border-slate-800 font-mono">
              {selectedHost.lastActivity}
            </div>
          </div>

          {/* Containment Action / Isolate Button */}
          <div className="pt-2">
            <button
              onClick={() => toggleHostIsolation(selectedHost.id)}
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-semibold text-xs tracking-wide transition-all shadow-md cursor-pointer ${
                selectedHost.status === 'isolated'
                  ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/50'
                  : 'bg-red-600 hover:bg-red-500 text-white shadow-red-900/50'
              }`}
            >
              {selectedHost.status === 'isolated' ? (
                <>
                  <Unlock className="w-4 h-4" />
                  Release Host Quarantine
                </>
              ) : (
                <>
                  <ShieldX className="w-4 h-4" />
                  Isolate Host (Contain Threat)
                </>
              )}
            </button>
            <p className="text-[10px] text-slate-500 text-center mt-1.5">
              Zero-Trust network segmentation blocks all inbound/outbound L3-L7 traffic.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DFIRAttackGraph;
