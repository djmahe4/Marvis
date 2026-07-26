import React from 'react';

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  accent?: 'teal' | 'green' | 'purple' | 'blue' | 'amber' | 'gray' | 'red';
}

const accentBorder: Record<string, string> = {
  teal: 'border-teal-500/30',
  green: 'border-green-500/30',
  purple: 'border-purple-500/30',
  blue: 'border-blue-500/30',
  amber: 'border-amber-500/30',
  gray: 'border-gray-700/50',
  red: 'border-red-500/30',
};

/** Thin wrapper around the existing `.glass-panel` visual language. */
export const Panel: React.FC<PanelProps> = ({ accent = 'gray', className = '', children, ...rest }) => (
  <div className={`glass-panel p-6 rounded-xl border ${accentBorder[accent]} ${className}`} {...rest}>
    {children}
  </div>
);

export default Panel;
