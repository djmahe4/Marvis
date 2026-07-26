import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ErrorStateProps {
  icon?: React.ReactNode;
  message: string;
  action?: React.ReactNode;
  className?: string;
}

/** New state the app never had -- today every failure just sets a
 * `statusMessage` string; this is the generic replacement for later phases. */
export const ErrorState: React.FC<ErrorStateProps> = ({ icon, message, action, className = '' }) => (
  <div className={`flex flex-col items-center justify-center text-center gap-3 py-10 text-red-400 ${className}`}>
    {icon ?? <AlertTriangle className="w-8 h-8 opacity-70" />}
    <p className="text-sm">{message}</p>
    {action}
  </div>
);

export default ErrorState;
