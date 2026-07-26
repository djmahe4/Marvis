import React from 'react';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  color?: 'teal' | 'green' | 'purple' | 'blue' | 'amber' | 'gray' | 'red';
}

const colorClasses: Record<string, string> = {
  teal: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
  green: 'bg-green-500/20 text-green-300 border-green-500/30',
  purple: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  blue: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  amber: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  gray: 'bg-white/5 text-gray-300 border-white/10',
  red: 'bg-red-500/20 text-red-300 border-red-500/30',
};

export const Badge: React.FC<BadgeProps> = ({ color = 'gray', className = '', children, ...rest }) => (
  <span
    className={`text-xs px-2 py-1 rounded-full border whitespace-nowrap ${colorClasses[color]} ${className}`}
    {...rest}
  >
    {children}
  </span>
);

export default Badge;
