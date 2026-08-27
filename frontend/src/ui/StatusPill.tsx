import React from 'react';

interface StatusPillProps {
  active: boolean;
  label: string;
  onClick?: () => void;
}

/** Subtle "Search running…" indicator -- a pulsing dot that only expands
 * into detail (SearchTray) on hover/click, per the "background search
 * should only surface a results tray or badge -- never take permanent
 * screen real estate" design note. */
export const StatusPill: React.FC<StatusPillProps> = ({ active, label, onClick }) => (
  <button
    onClick={onClick}
    className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-300 hover:bg-white/10 transition-colors"
  >
    <span className="relative flex h-2 w-2">
      {active && (
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-400 opacity-75" />
      )}
      <span className={`relative inline-flex h-2 w-2 rounded-full ${active ? 'bg-purple-400' : 'bg-gray-600'}`} />
    </span>
    {label}
  </button>
);

export default StatusPill;
