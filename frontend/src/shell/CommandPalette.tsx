import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';

interface Command {
  label: string;
  to: string;
}

// Minimal ctrl-K palette: navigates between the routes that exist this
// phase. Fuzzier matching / cross-surface "Analyze with..." dispatch is a
// later phase (per the plan, this is sufficient for Phase 7).
const COMMANDS: Command[] = [
  { label: 'Home', to: '/' },
  { label: 'Ingest', to: '/ingest' },
  { label: 'Sources', to: '/sources' },
  { label: 'Personas', to: '/personas' },
  { label: 'Circuits', to: '/circuits' },
  { label: 'Circuit Builder (classic)', to: '/circuits/legacy' },
  { label: 'Research', to: '/research' },
  { label: 'Wiki & CVE', to: '/knowledge' },
  { label: 'Agents', to: '/agents' },
  { label: 'Analytics', to: '/analytics' },
];

export const CommandPalette: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  if (!open) return null;

  const filtered = COMMANDS.filter((c) => c.label.toLowerCase().includes(query.toLowerCase()));

  const go = (to: string) => {
    navigate(to);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-32 px-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="glass-panel relative w-full max-w-lg rounded-xl border border-white/10 overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-gray-500" />
          <input
            autoFocus
            className="bg-transparent flex-1 outline-none text-sm text-gray-100 placeholder:text-gray-500"
            placeholder="Jump to..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filtered[0]) go(filtered[0].to);
            }}
          />
        </div>
        <div className="max-h-72 overflow-y-auto">
          {filtered.length === 0 && <div className="px-4 py-3 text-sm text-gray-500">No matches.</div>}
          {filtered.map((c) => (
            <button
              key={c.to}
              onClick={() => go(c.to)}
              className="w-full text-left px-4 py-2.5 text-sm text-gray-200 hover:bg-white/5"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
