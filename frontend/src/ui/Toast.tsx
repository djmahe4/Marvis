import React from 'react';
import { CheckCircle2, XCircle, Info } from 'lucide-react';

export interface ToastProps {
  message: string;
  kind?: 'success' | 'error' | 'info';
  onDismiss?: () => void;
}

const iconFor: Record<string, React.ReactNode> = {
  success: <CheckCircle2 className="w-4 h-4 text-green-400" />,
  error: <XCircle className="w-4 h-4 text-red-400" />,
  info: <Info className="w-4 h-4 text-blue-400" />,
};

/** Single toast row -- callers own the list/timing; this is presentational only. */
export const Toast: React.FC<ToastProps> = ({ message, kind = 'info', onDismiss }) => (
  <div className="glass-panel flex items-center gap-2 px-4 py-3 rounded-xl border border-white/10 text-sm text-gray-200 shadow-lg">
    {iconFor[kind]}
    <span className="flex-1">{message}</span>
    {onDismiss && (
      <button onClick={onDismiss} className="text-gray-500 hover:text-gray-300 text-xs">
        Dismiss
      </button>
    )}
  </div>
);

export default Toast;
