"""Sandbox agent for generating live in-browser simulation code."""

from __future__ import annotations

import logging
import re
from typing import Any, Optional

from marvis.genai_client import GenAIClient

logger = logging.getLogger("marvis.sandbox_agent")

HTML_PHYSICS_TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Marvis Interactive Physics Simulation</title>
  <style>
    body {
      margin: 0;
      padding: 16px;
      background: #090d16;
      color: #e2e8f0;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    h2 { margin-top: 0; color: #38bdf8; }
    canvas {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 8px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    }
    .controls {
      margin-top: 12px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    button {
      background: #0284c7;
      color: white;
      border: none;
      padding: 8px 16px;
      border-radius: 4px;
      cursor: pointer;
      font-weight: 500;
    }
    button:hover { background: #0369a1; }
    label { font-size: 14px; color: #94a3b8; }
  </style>
</head>
<body>
  <h2>Physics Particle Simulation</h2>
  <canvas id="simCanvas" width="600" height="400"></canvas>
  <div class="controls">
    <button id="resetBtn">Reset</button>
    <button id="pauseBtn">Pause/Resume</button>
    <label>Gravity: <input type="range" id="gravitySlider" min="0" max="1" step="0.05" value="0.2"></label>
  </div>
  <script>
    const canvas = document.getElementById('simCanvas');
    const ctx = canvas.getContext('2d');
    let gravity = 0.2;
    let running = true;
    let particles = [];

    class Particle {
      constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = (Math.random() - 0.5) * 6 - 2;
        this.radius = 4 + Math.random() * 4;
        this.color = `hsl(${Math.random() * 60 + 180}, 80%, 60%)`;
      }
      update() {
        this.vy += gravity;
        this.x += this.vx;
        this.y += this.vy;
        if (this.y + this.radius > canvas.height) {
          this.y = canvas.height - this.radius;
          this.vy *= -0.75;
        }
        if (this.x - this.radius < 0 || this.x + this.radius > canvas.width) {
          this.vx *= -0.75;
          this.x = Math.max(this.radius, Math.min(canvas.width - this.radius, this.x));
        }
      }
      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
      }
    }

    function init() {
      particles = [];
      for (let i = 0; i < 60; i++) {
        particles.push(new Particle(canvas.width / 2, canvas.height / 3));
      }
    }

    function loop() {
      if (running) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => {
          p.update();
          p.draw();
        });
      }
      requestAnimationFrame(loop);
    }

    document.getElementById('resetBtn').onclick = init;
    document.getElementById('pauseBtn').onclick = () => { running = !running; };
    document.getElementById('gravitySlider').oninput = (e) => { gravity = parseFloat(e.target.value); };

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      for (let i = 0; i < 15; i++) particles.push(new Particle(x, y));
    });

    init();
    loop();
  </script>
</body>
</html>"""

HTML_QUANTUM_TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Interactive Bloch Sphere</title>
  <style>
    body {
      margin: 0;
      padding: 16px;
      background: #0b0f19;
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    h2 { color: #a855f7; margin-bottom: 8px; }
    canvas {
      background: #030712;
      border: 1px solid #1f2937;
      border-radius: 8px;
    }
    .controls {
      margin-top: 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
    }
    button {
      background: #7c3aed;
      color: white;
      border: none;
      padding: 6px 14px;
      border-radius: 4px;
      cursor: pointer;
    }
    button:hover { background: #6d28d9; }
    .state-readout {
      margin-top: 10px;
      font-family: monospace;
      color: #38bdf8;
    }
  </style>
</head>
<body>
  <h2>Interactive Bloch Sphere Simulator</h2>
  <canvas id="blochCanvas" width="450" height="450"></canvas>
  <div class="controls">
    <button onclick="applyGate('H')">H (Hadamard)</button>
    <button onclick="applyGate('X')">X (Pauli-X / NOT)</button>
    <button onclick="applyGate('Y')">Y (Pauli-Y)</button>
    <button onclick="applyGate('Z')">Z (Pauli-Z)</button>
    <button onclick="resetState()">|0⟩ (Reset)</button>
  </div>
  <div class="state-readout" id="readout">|ψ⟩ = 1.000|0⟩ + 0.000|1⟩</div>
  <script>
    const canvas = document.getElementById('blochCanvas');
    const ctx = canvas.getContext('2d');
    let theta = 0; // polar angle [0, PI]
    let phi = 0;   // azimuthal angle [0, 2PI]

    function resetState() { theta = 0; phi = 0; render(); }

    function applyGate(gate) {
      if (gate === 'X') {
        theta = Math.PI - theta;
        phi = (phi + Math.PI) % (2 * Math.PI);
      } else if (gate === 'Z') {
        phi = (phi + Math.PI) % (2 * Math.PI);
      } else if (gate === 'Y') {
        theta = Math.PI - theta;
      } else if (gate === 'H') {
        if (Math.abs(theta) < 0.01) { theta = Math.PI / 2; phi = 0; }
        else if (Math.abs(theta - Math.PI) < 0.01) { theta = Math.PI / 2; phi = Math.PI; }
        else { theta = 0; phi = 0; }
      }
      render();
    }

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const r = 160;

      // Draw sphere outline
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Equator ellipse
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.35, 0, 0, Math.PI * 2);
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Axes
      ctx.strokeStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r - 20); ctx.lineTo(cx, cy + r + 20); // Z axis
      ctx.moveTo(cx - r - 20, cy); ctx.lineTo(cx + r + 20, cy); // X/Y axis
      ctx.stroke();

      // Axis labels
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.fillText('|0⟩ (+Z)', cx + 8, cy - r - 8);
      ctx.fillText('|1⟩ (-Z)', cx + 8, cy + r + 18);

      // State vector calculation
      const x = r * Math.sin(theta) * Math.cos(phi);
      const y = r * Math.sin(theta) * Math.sin(phi) * 0.35;
      const z = -r * Math.cos(theta);

      const vx = cx + x;
      const vy = cy + z + y;

      // Draw vector
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(vx, vy);
      ctx.stroke();

      // Pointer dot
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(vx, vy, 6, 0, Math.PI * 2);
      ctx.fill();

      // Update readout
      const alpha = Math.cos(theta / 2);
      const beta = Math.sin(theta / 2);
      document.getElementById('readout').innerText =
        `|ψ⟩ = ${alpha.toFixed(3)}|0⟩ + ${beta.toFixed(3)}e^(${phi.toFixed(2)}i)|1⟩`;
    }

    render();
  </script>
</body>
</html>"""

PYODIDE_PYTHON_TEMPLATE = """# Marvis Pyodide In-Browser Python Simulation
import math

def simulate_qubit_evolution(steps=10):
    print("Running Qubit Superposition & Phase Drift Simulation...")
    states = []
    for step in range(steps):
        theta = (step / steps) * math.pi
        phi = (step / steps) * 2 * math.pi
        alpha = math.cos(theta / 2)
        beta = math.sin(theta / 2)
        p0 = alpha ** 2
        p1 = beta ** 2
        states.append({"step": step, "theta": round(theta, 3), "P(|0>)": round(p0, 3), "P(|1>)": round(p1, 3)})
        print(f"Step {step:02d}: |ψ⟩ = {alpha:.3f}|0⟩ + {beta:.3f}e^({phi:.2f}i)|1⟩ -> P(|0|)={p0:.2f}, P(|1|)={p1:.2f}")
    return states

results = simulate_qubit_evolution()
print(f"Simulation completed with {len(results)} evaluated time steps.")
"""


class SandboxAgent:
    """Agent that generates self-contained, live executable browser simulation code."""

    def __init__(self, genai_client: Optional[GenAIClient] = None) -> None:
        self.genai_client = genai_client

    def generate_simulation_code(self, prompt: str, language: str = "html") -> dict[str, str]:
        """Generate simulation code (HTML5 Canvas physics, interactive Bloch sphere, or Pyodide python)."""
        clean_lang = (language or "html").lower().strip()
        lower_prompt = prompt.lower()

        # If LLM client is available and active, attempt dynamic generation
        if self.genai_client is not None:
            try:
                system_instruction = (
                    f"You are the Marvis Sandbox Agent. Generate complete, self-contained, valid {clean_lang} code "
                    "for an in-browser interactive simulation matching the user request. "
                    "Return ONLY the executable code enclosed in triple backticks."
                )
                response = self.genai_client.generate_content(
                    model="gemini-2.5-flash",
                    contents=[f"User request: {prompt}"],
                    system_instruction=system_instruction,
                )
                if response and response.text:
                    match = re.search(r"```(?:html|python|javascript)?\s*([\s\S]*?)```", response.text)
                    code = match.group(1).strip() if match else response.text.strip()
                    return {
                        "code": code,
                        "language": clean_lang,
                        "instructions": "Execute in in-browser iframe or Pyodide sandbox.",
                    }
            except Exception as e:
                logger.warning("Dynamic LLM generation failed, falling back to built-in templates: %s", e)

        # Built-in robust template routing
        if "python" in clean_lang or "pyodide" in clean_lang:
            return {
                "code": PYODIDE_PYTHON_TEMPLATE,
                "language": "python",
                "instructions": "Run inside Pyodide WebAssembly runtime.",
            }

        if any(w in lower_prompt for w in ["quantum", "bloch", "qubit", "superposition", "spin"]):
            return {
                "code": HTML_QUANTUM_TEMPLATE,
                "language": "html",
                "instructions": "Render in browser iframe with interactive canvas controls.",
            }

        return {
            "code": HTML_PHYSICS_TEMPLATE,
            "language": "html",
            "instructions": "Render in browser iframe with canvas physics loop.",
        }
