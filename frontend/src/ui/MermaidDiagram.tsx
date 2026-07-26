// frontend/src/ui/MermaidDiagram.tsx
// Renders a Mermaid chart string (produced backend-side by
// marvis/quantum/mermaid.py::circuit_to_mermaid, so the diagram can never
// drift from the compiler's own semantics -- this component just draws it).
import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';

let initialized = false;
function ensureInit() {
  if (initialized) return;
  mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'strict' });
  initialized = true;
}

// Auto-correct common syntax issues like unquoted node labels with symbols/parentheses
function autoCorrectMermaid(def: string): string {
  if (!def) return '';
  return def
    .replace(/\[([^"\n\]]+)\]/g, (match, inner) => {
      const trimmed = inner.trim();
      if (/^".*"$/.test(trimmed)) return match;
      return `["${trimmed}"]`;
    })
    .replace(/\(([^"\n()]+)\)/g, (match, inner) => {
      const trimmed = inner.trim();
      if (/^".*"$/.test(trimmed) || /^(autonumber|end|subgraph|rect|loop|alt|opt|par)/i.test(trimmed)) return match;
      return `("${trimmed}")`;
    });
}

let counter = 0;

interface MermaidDiagramProps {
  chart: string;
  className?: string;
}

export const MermaidDiagram: React.FC<MermaidDiagramProps> = ({ chart, className }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const idRef = useRef(`mermaid-${++counter}`);

  useEffect(() => {
    ensureInit();
    let cancelled = false;
    if (!chart || !chart.trim()) {
      setError(null);
      if (containerRef.current) containerRef.current.innerHTML = '';
      return;
    }

    // 1st Attempt: Render raw chart
    mermaid
      .render(idRef.current, chart)
      .then(({ svg }) => {
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg;
          setError(null);
        }
      })
      .catch((err1) => {
        // 2nd Attempt: Auto-correct unquoted labels/symbols and retry
        const correctedChart = autoCorrectMermaid(chart);
        const retryId = `${idRef.current}-fix`;
        mermaid
          .render(retryId, correctedChart)
          .then(({ svg }) => {
            if (!cancelled && containerRef.current) {
              containerRef.current.innerHTML = svg;
              setError(null);
            }
          })
          .catch(() => {
            // Fallback: Display error message and raw chart code block
            if (!cancelled) {
              const mainError = err1 instanceof Error ? err1.message : String(err1);
              setError(mainError);
            }
          });
      });

    return () => {
      cancelled = true;
    };
  }, [chart]);

  if (error) {
    return (
      <div className={className}>
        <p className="text-xs text-red-400 mb-2">Diagram failed to render: {error}</p>
        <pre className="text-xs text-gray-400 overflow-x-auto whitespace-pre-wrap">{chart}</pre>
      </div>
    );
  }

  return <div ref={containerRef} className={className} />;
};

export default MermaidDiagram;
