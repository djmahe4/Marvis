import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  message: string;
  action?: React.ReactNode;
  className?: string;
}

/** New state the app never had -- generic icon/message/action slot, used
 * more heavily starting phase 9-10. */
export const EmptyState: React.FC<EmptyStateProps> = ({ icon, message, action, className = '' }) => (
  <div className={`flex flex-col items-center justify-center text-center gap-3 py-10 text-gray-500 ${className}`}>
    {icon ?? <Inbox className="w-8 h-8 opacity-50" />}
    <p className="text-sm">{message}</p>
    {action}
  </div>
);

export default EmptyState;
