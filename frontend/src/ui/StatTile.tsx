import React from 'react';

interface StatTileProps {
  label: string;
  value: React.ReactNode;
  className?: string;
}

export const StatTile: React.FC<StatTileProps> = ({ label, value, className = '' }) => (
  <div className={`glass-panel p-4 text-center rounded-xl ${className}`}>
    <div className="text-xs text-gray-400 mb-1">{label}</div>
    <div className="text-2xl font-bold text-purple-400">{value}</div>
  </div>
);

export default StatTile;
