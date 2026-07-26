import React from 'react';

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
}

interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({ items, activeId, onChange, className = '' }) => (
  <div className={`flex gap-2 ${className}`}>
    {items.map((item) => (
      <button
        key={item.id}
        onClick={() => onChange(item.id)}
        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
          activeId === item.id
            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
            : 'text-gray-400 hover:bg-white/5 hover:text-gray-200 border border-transparent'
        }`}
      >
        {item.icon}
        {item.label}
      </button>
    ))}
  </div>
);

export default Tabs;
