import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface FloatingAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
}

interface FloatingActionBarProps {
  actions: FloatingAction[];
}

/** Bottom-right pill row for the research workspace's quick actions (Save
 * Entry / Add Source / Run Chaos / Export) -- stays out of the way of the
 * chat stage until needed. */
export const FloatingActionBar: React.FC<FloatingActionBarProps> = ({ actions }) => (
  <div className="fixed bottom-6 right-6 z-30 flex items-center gap-2">
    {actions.map((action) => (
      <button
        key={action.label}
        onClick={action.onClick}
        disabled={action.disabled}
        title={action.label}
        className="btn-glass flex items-center gap-2 rounded-full px-4 py-2 text-sm shadow-lg disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <action.icon className="w-4 h-4" />
        <span className="hidden sm:inline">{action.label}</span>
      </button>
    ))}
  </div>
);

export default FloatingActionBar;
