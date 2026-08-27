import React from 'react';
import { X } from 'lucide-react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  side?: 'left' | 'right';
  /** Tailwind max-width class for the drawer panel. Defaults to `max-w-sm`
   * (unchanged for existing callers); wider drawers (e.g. the Sources
   * browser) can pass `max-w-2xl` etc. */
  width?: string;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({ open, onClose, title, side = 'right', width = 'max-w-sm', children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`glass-panel relative h-full w-full ${width} p-6 overflow-y-auto border-white/10 ${
          side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r'
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          {title && <h3 className="text-lg font-semibold text-gray-100">{title}</h3>}
          <button onClick={onClose} className="text-gray-400 hover:text-gray-200 ml-auto">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export default Drawer;
