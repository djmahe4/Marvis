import React from 'react';
import { Check } from 'lucide-react';

interface StepperProps {
  steps: string[];
  currentIndex: number;
  className?: string;
}

export const Stepper: React.FC<StepperProps> = ({ steps, currentIndex, className = '' }) => (
  <div className={`flex items-center gap-2 ${className}`}>
    {steps.map((step, i) => (
      <React.Fragment key={step}>
        <div
          className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-full border ${
            i < currentIndex
              ? 'bg-teal-500/20 text-teal-300 border-teal-500/30'
              : i === currentIndex
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                : 'text-gray-500 border-white/10'
          }`}
        >
          {i < currentIndex && <Check className="w-3 h-3" />}
          {step}
        </div>
        {i < steps.length - 1 && <div className="w-4 h-px bg-white/10" />}
      </React.Fragment>
    ))}
  </div>
);

export default Stepper;
