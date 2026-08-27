import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  RotateCcw,
  Code2,
  Terminal,
  Maximize2,
  Minimize2,
  Sparkles,
  Layers,
  Copy,
  Check
} from 'lucide-react';

interface Template {
  id: string;
  name: string;
  category: 'Quantum' | 'DFIR' | 'WebGL' | 'Canvas';
  description: string;
  code: string;
}

const TEMPLATES: Template[] = [
  {
    id: 'quantum-wave',
    name: 'Quantum Wavepacket Dispersion',
    category: 'Quantum',
    description: '1D Schrödinger wavepacket simulation over a potential barrier',
    code: `<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; background: #020617; color: #f8fafc; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; overflow: hidden; }
    canvas { background: #0f172a; border-radius: 8px; border: 1px solid #1e293b; box-shadow: 0 4px 20px rgba(0,0,0,0.5); }
    .hud { margin-top: 10px; font-size: 12px; color: #94a3b8; font-family: monospace; }
  </style>
</head>
<body>
  <canvas id="cv" width="600" height="280"></canvas>
  <div class="hud">Probability Density |ψ(x,t)|² & Real/Imaginary Components</div>
  <script>
    console.log("Initializing Quantum Wavepacket Engine...");
    const canvas = document.getElementById('cv');
    const ctx = canvas.getContext('2d');
    const N = 200;
    let t = 0;
    
    function draw() {
      t += 0.04;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Draw Potential Barrier
      ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
      ctx.fillRect(280, 40, 40, 200);
      ctx.strokeStyle = '#ef4444';
      ctx.strokeRect(280, 40, 40, 200);
      ctx.fillStyle = '#f87171';
      ctx.font = '10px monospace';
      ctx.fillText('V(x) Barrier', 270, 30);
      
      // Wavepacket parameters
      const x0 = 120 + Math.sin(t * 0.5) * 80;
      const sigma = 35;
      const k0 = 0.15;
      
      // Plot wave function
      ctx.beginPath();
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 2.5;
      
      for (let i = 0; i < canvas.width; i += 2) {
        const x = i;
        const envelope = Math.exp(-Math.pow(x - x0, 2) / (2 * sigma * sigma));
        const psiReal = envelope * Math.cos(k0 * x - t * 3);
        const y = 140 - psiReal * 70;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      
      // Plot probability density |psi|^2
      ctx.beginPath();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.moveTo(0, 240);
      for (let i = 0; i < canvas.width; i += 2) {
        const x = i;
        const envelope = Math.exp(-Math.pow(x - x0, 2) / (2 * sigma * sigma));
        const prob = envelope * envelope;
        const y = 240 - prob * 90;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(canvas.width, 240);
      ctx.closePath();
      ctx.fill();
      
      requestAnimationFrame(draw);
    }
    draw();
    console.log("Simulation running at 60 FPS.");
  </script>
</body>
</html>`,
  },
  {
    id: 'dfir-radar',
    name: 'DFIR Threat Radar Matrix',
    category: 'DFIR',
    description: 'Dynamic canvas radar visualizing real-time anomalous egress packets',
    code: `<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; background: #020617; color: #f8fafc; font-family: monospace; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; }
    canvas { background: #090d16; border-radius: 50%; border: 2px solid #ef4444; box-shadow: 0 0 25px rgba(239,68,68,0.3); }
    .status { margin-top: 14px; font-size: 11px; color: #f87171; letter-spacing: 1px; }
  </style>
</head>
<body>
  <canvas id="radar" width="320" height="320"></canvas>
  <div class="status">[!] THREAT RADAR ACTIVE - 4 ANOMALIES DETECTED</div>
  <script>
    console.log("[RADAR] Initializing Zero-Trust Network Sweep...");
    const canvas = document.getElementById('radar');
    const ctx = canvas.getContext('2d');
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    let angle = 0;
    
    const blips = [
      { r: 70, th: 1.2, label: '10.0.20.14:445', color: '#ef4444' },
      { r: 110, th: 3.8, label: 'C2:185.220.101', color: '#f59e0b' },
      { r: 40, th: 5.1, label: 'DB:5432 Spray', color: '#ef4444' },
      { r: 130, th: 0.5, label: '10.0.10.5 (DC)', color: '#38bdf8' }
    ];
    
    function render() {
      angle += 0.03;
      ctx.fillStyle = 'rgba(9, 13, 22, 0.15)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Radar rings
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      [40, 80, 120, 150].forEach(radius => {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
      });
      
      // Sweep beam
      const sweepX = cx + Math.cos(angle) * 150;
      const sweepY = cy + Math.sin(angle) * 150;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
      ctx.lineWidth = 2;
      ctx.moveTo(cx, cy);
      ctx.lineTo(sweepX, sweepY);
      ctx.stroke();
      
      // Draw blips
      blips.forEach(b => {
        const bx = cx + Math.cos(b.th) * b.r;
        const by = cy + Math.sin(b.th) * b.r;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.font = '9px monospace';
        ctx.fillText(b.label, bx + 6, by + 3);
      });
      
      requestAnimationFrame(render);
    }
    render();
  </script>
</body>
</html>`,
  },
  {
    id: 'qubit-bloch-2d',
    name: 'Qubit State Phase Wheel',
    category: 'Quantum',
    description: 'Interactive phase interference & Hadamard transformation animation',
    code: `<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; background: #030712; color: #f9fafb; font-family: monospace; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; }
    canvas { background: #0b0f19; border-radius: 8px; border: 1px solid #1f2937; }
    .btn { margin-top: 10px; padding: 6px 14px; background: #0284c7; border: none; border-radius: 6px; color: white; cursor: pointer; font-weight: bold; }
    .btn:hover { background: #0369a1; }
  </style>
</head>
<body>
  <canvas id="phase" width="480" height="240"></canvas>
  <button class="btn" onclick="togglePulse()">Apply Phase Shift (S-Gate)</button>
  <script>
    console.log("Initializing Phase Interference visualizer...");
    const canvas = document.getElementById('phase');
    const ctx = canvas.getContext('2d');
    let phaseOffset = 0;
    let pulse = false;
    
    function togglePulse() {
      phaseOffset += Math.PI / 2;
      console.log("Phase shifted by +pi/2. New offset: " + phaseOffset.toFixed(2));
    }
    
    let t = 0;
    function loop() {
      t += 0.05;
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Draw grid
      ctx.strokeStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(0, 120); ctx.lineTo(canvas.width, 120);
      ctx.stroke();
      
      // Draw Wave 1 (|0> component)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x < canvas.width; x++) {
        const y = 120 + Math.sin(x * 0.05 + t) * 45;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      
      // Draw Wave 2 (|1> component with phase shift)
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x < canvas.width; x++) {
        const y = 120 + Math.sin(x * 0.05 + t + phaseOffset) * 45;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      
      // Superposition sum |psi>
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x < canvas.width; x++) {
        const y1 = Math.sin(x * 0.05 + t) * 45;
        const y2 = Math.sin(x * 0.05 + t + phaseOffset) * 45;
        const ySum = 120 + (y1 + y2) * 0.6;
        if (x === 0) ctx.moveTo(x, ySum); else ctx.lineTo(x, ySum);
      }
      ctx.stroke();
      
      ctx.fillStyle = '#a855f7';
      ctx.font = '11px monospace';
      ctx.fillText('|ψ⟩ = (|0⟩ + e^(iφ)|1⟩)/√2 Superposition', 20, 25);
      
      requestAnimationFrame(loop);
    }
    loop();
  </script>
</body>
</html>`,
  },
];

interface LiveSandboxProps {
  initialCode?: string;
  language?: string;
}

export const LiveSandbox: React.FC<LiveSandboxProps> = ({ initialCode }) => {
  const [selectedTemplate, setSelectedTemplate] = useState<string>(TEMPLATES[0].id);
  const [code, setCode] = useState<string>(initialCode || TEMPLATES[0].code);
  const [logs, setLogs] = useState<{ type: 'log' | 'warn' | 'error'; message: string }[]>([]);
  const [showEditor, setShowEditor] = useState<boolean>(true);
  const [showConsole, setShowConsole] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Load template code
  const handleSelectTemplate = (tplId: string) => {
    const tpl = TEMPLATES.find((t) => t.id === tplId);
    if (tpl) {
      setSelectedTemplate(tplId);
      setCode(tpl.code);
      setLogs([]);
    }
  };

  // Run/Execute code inside iframe
  const runCode = () => {
    if (!iframeRef.current) return;
    setLogs([]);

    // Inject message interceptor into code
    const consoleInterceptor = `
      <script>
        (function() {
          const sendLog = (type, args) => {
            const message = Array.from(args).map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
            window.parent.postMessage({ type: 'SANDBOX_CONSOLE', logType: type, message }, '*');
          };
          const origLog = console.log;
          const origWarn = console.warn;
          const origError = console.error;
          console.log = function() { origLog.apply(console, arguments); sendLog('log', arguments); };
          console.warn = function() { origWarn.apply(console, arguments); sendLog('warn', arguments); };
          console.error = function() { origError.apply(console, arguments); sendLog('error', arguments); };
          window.onerror = function(msg, url, line) {
            sendLog('error', [msg + ' (line ' + line + ')']);
          };
        })();
      </script>
    `;

    const fullDoc = code.includes('<head>')
      ? code.replace('<head>', `<head>${consoleInterceptor}`)
      : `${consoleInterceptor}${code}`;

    iframeRef.current.srcdoc = fullDoc;
  };

  // Listen for iframe console messages
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'SANDBOX_CONSOLE') {
        setLogs((prev) => [
          ...prev.slice(-40),
          { type: e.data.logType || 'log', message: e.data.message },
        ]);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Run code on initial load or template switch
  useEffect(() => {
    runCode();
  }, [code]);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`flex flex-col bg-slate-950 text-slate-100 rounded-xl border border-slate-800 shadow-2xl overflow-hidden ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'w-full h-[680px]'
      }`}
    >
      {/* Sandbox Navigation Bar */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 backdrop-blur">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-slate-100 flex items-center gap-2">
              Live Simulation Sandbox Runner
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
                In-Browser Iframe Runtime
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Interactive HTML5/Canvas & WebGL execution environment
            </p>
          </div>
        </div>

        {/* Template Selector & Toolbar */}
        <div className="flex items-center space-x-2">
          {/* Template dropdown */}
          <div className="flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700">
            <Layers className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1" />
            <select
              value={selectedTemplate}
              onChange={(e) => handleSelectTemplate(e.target.value)}
              className="bg-transparent text-xs text-slate-200 outline-none pr-2 cursor-pointer font-medium"
            >
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id} className="bg-slate-900 text-slate-100">
                  {t.name} ({t.category})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={runCode}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors cursor-pointer shadow-sm"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Run
          </button>

          <button
            onClick={() => setShowEditor(!showEditor)}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              showEditor
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
            title="Toggle Code Editor"
          >
            <Code2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowConsole(!showConsole)}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              showConsole
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
            title="Toggle Console Drawer"
          >
            <Terminal className="w-4 h-4" />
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

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Code Editor Panel */}
        {showEditor && (
          <div className="w-full lg:w-1/2 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-950">
            <div className="flex items-center justify-between px-4 py-2 bg-slate-900/60 border-b border-slate-800 text-xs">
              <span className="font-mono text-slate-400 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                index.html
              </span>
              <div className="flex items-center space-x-1.5">
                <button
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => handleSelectTemplate(selectedTemplate)}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                  title="Reset to original template"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>

            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full p-4 bg-slate-950 text-slate-200 font-mono text-xs leading-relaxed resize-none outline-none selection:bg-cyan-500/30 overflow-y-auto"
            />
          </div>
        )}

        {/* Live Runner & Execution Viewport */}
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-900">
          {/* Iframe Simulation Area */}
          <div className="flex-1 relative bg-black">
            <iframe
              ref={iframeRef}
              title="Simulation Runner"
              sandbox="allow-scripts allow-same-origin"
              className="w-full h-full border-0"
            />
          </div>

          {/* Integrated Console Drawer */}
          {showConsole && (
            <div className="h-40 bg-slate-950 border-t border-slate-800 flex flex-col font-mono text-xs">
              <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/80 border-b border-slate-800 text-[11px] text-slate-400">
                <div className="flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Sandbox Console Output</span>
                </div>
                <button
                  onClick={() => setLogs([])}
                  className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
                >
                  Clear Console
                </button>
              </div>

              <div className="flex-1 p-2.5 overflow-y-auto space-y-1">
                {logs.length === 0 ? (
                  <div className="text-slate-600 italic text-[11px]">
                    No console logs emitted yet.
                  </div>
                ) : (
                  logs.map((log, idx) => (
                    <div
                      key={idx}
                      className={`text-[11px] leading-relaxed flex items-start gap-1.5 ${
                        log.type === 'error'
                          ? 'text-red-400'
                          : log.type === 'warn'
                          ? 'text-amber-400'
                          : 'text-slate-300'
                      }`}
                    >
                      <span className="text-slate-600 select-none">&gt;</span>
                      <span className="break-all">{log.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LiveSandbox;
