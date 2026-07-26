import React from 'react';
import { Loader2 } from 'lucide-react';

interface SpinnerProps {
  className?: string;
  label?: string;
}

export const Spinner: React.FC<SpinnerProps> = ({ className = '', label }) => (
  <span className={`inline-flex items-center gap-2 text-gray-400 ${className}`}>
    <Loader2 className="w-4 h-4 animate-spin" />
    {label}
  </span>
);

export default Spinner;
