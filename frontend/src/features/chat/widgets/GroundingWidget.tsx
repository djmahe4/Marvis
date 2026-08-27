import React, { useState, useEffect } from 'react';
import { Eye, Hand, Volume2, Flower2, Coffee, Wind, Play, Pause, CheckCircle2 } from 'lucide-react';
import { Badge, Button } from '../../../ui';

interface GroundingItem {
  count: number;
  sense: string;
  instruction: string;
  icon: React.ElementType;
  items: string[];
}

const DEFAULT_GROUNDING_STEPS: GroundingItem[] = [
  { count: 5, sense: 'Sight', instruction: '5 things you can SEE around you', icon: Eye, items: ['', '', '', '', ''] },
  { count: 4, sense: 'Touch', instruction: '4 things you can physically FEEL', icon: Hand, items: ['', '', '', ''] },
  { count: 3, sense: 'Sound', instruction: '3 things you can HEAR right now', icon: Volume2, items: ['', '', ''] },
  { count: 2, sense: 'Smell', instruction: '2 things you can SMELL', icon: Flower2, items: ['', ''] },
  { count: 1, sense: 'Taste', instruction: '1 thing you can TASTE', icon: Coffee, items: [''] },
];

interface GroundingWidgetProps {
  technique?: string;
  className?: string;
}

export const GroundingWidget: React.FC<GroundingWidgetProps> = ({ technique, className = '' }) => {
  const [activeTab, setActiveTab] = useState<'sensory' | 'breathing'>(
    technique === 'box_breathing' || technique === 'breathing' ? 'breathing' : 'sensory'
  );

  // Sensory checklist state
  const [steps, setSteps] = useState<GroundingItem[]>(DEFAULT_GROUNDING_STEPS);
  const [checkedSteps, setCheckedSteps] = useState<string[]>([]);

  const handleToggleCheck = (stepIdx: number, itemIdx: number) => {
    const key = `${stepIdx}-${itemIdx}`;
    setCheckedSteps((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleInputChange = (stepIdx: number, itemIdx: number, val: string) => {
    setSteps((prev) => {
      const next = [...prev];
      next[stepIdx].items[itemIdx] = val;
      return next;
    });
  };

  // 4-7-8 Breathing visualizer state
  // Inhale: 4s, Hold: 7s, Exhale: 8s
  const [isBreathingActive, setIsBreathingActive] = useState(false);
  const [breathPhase, setBreathPhase] = useState<'Inhale' | 'Hold' | 'Exhale'>('Inhale');
  const [countdown, setCountdown] = useState(4);
  const [cycleCount, setCycleCount] = useState(0);

  useEffect(() => {
    let timer: any = null;
    if (isBreathingActive) {
      timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            if (breathPhase === 'Inhale') {
              setBreathPhase('Hold');
              return 7;
            } else if (breathPhase === 'Hold') {
              setBreathPhase('Exhale');
              return 8;
            } else {
              setBreathPhase('Inhale');
              setCycleCount((c) => c + 1);
              return 4;
            }
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      setCountdown(4);
      setBreathPhase('Inhale');
    }
    return () => clearInterval(timer);
  }, [isBreathingActive, breathPhase]);

  // Breathing circle scale style
  const getCircleScaleClass = () => {
    if (!isBreathingActive) return 'scale-100 opacity-60';
    if (breathPhase === 'Inhale') return 'scale-150 transition-all duration-[4000ms] ease-in-out bg-teal-500/30 border-teal-400 shadow-teal-500/40 shadow-2xl';
    if (breathPhase === 'Hold') return 'scale-150 transition-none bg-amber-500/30 border-amber-400 shadow-amber-500/40 shadow-2xl';
    return 'scale-75 transition-all duration-[8000ms] ease-in-out bg-indigo-500/30 border-indigo-400 shadow-indigo-500/40 shadow-2xl';
  };

  return (
    <div className={`glass-panel rounded-xl border border-teal-500/20 p-4 bg-gray-900/70 ${className}`}>
      {/* Tab Switcher */}
      <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-3">
        <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/5">
          <button
            type="button"
            onClick={() => setActiveTab('sensory')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-all ${
              activeTab === 'sensory'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            5-4-3-2-1 Sensory
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('breathing')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-all ${
              activeTab === 'breathing'
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            4-7-8 Box Breathing
          </button>
        </div>
        <Badge color="teal">{activeTab === 'sensory' ? 'Grounding Routine' : 'Nervous System Reset'}</Badge>
      </div>

      {/* 5-4-3-2-1 Sensory Tab */}
      {activeTab === 'sensory' && (
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            Acknowledge your surroundings to soothe anxiety, reduce cognitive load, and anchor focus.
          </p>

          <div className="space-y-2.5">
            {steps.map((step, sIdx) => {
              const StepIcon = step.icon as any;
              return (
                <div key={sIdx} className="glass-panel rounded-lg border border-white/10 p-2.5 bg-black/30">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="p-1 rounded bg-teal-500/10 text-teal-300 border border-teal-500/20">
                      <StepIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-semibold text-gray-200">{step.instruction}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-6">
                    {step.items.map((val, iIdx) => {
                      const isChecked = checkedSteps.includes(`${sIdx}-${iIdx}`);
                      return (
                        <div key={iIdx} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleCheck(sIdx, iIdx)}
                            className="accent-teal-500 rounded cursor-pointer"
                          />
                          <input
                            type="text"
                            value={val}
                            onChange={(e) => handleInputChange(sIdx, iIdx, e.target.value)}
                            placeholder={`Item #${iIdx + 1}...`}
                            className={`bg-black/40 border border-white/5 rounded px-2 py-0.5 text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-teal-500/50 w-full ${
                              isChecked ? 'line-through text-gray-500' : ''
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4-7-8 Breathing Tab */}
      {activeTab === 'breathing' && (
        <div className="flex flex-col items-center justify-center py-6 text-center">
          {/* Animated Circle Visualizer */}
          <div className="relative flex items-center justify-center w-48 h-48 my-4">
            <div
              className={`w-32 h-32 rounded-full border-2 flex flex-col items-center justify-center transition-all ${getCircleScaleClass()}`}
            >
              <Wind className="w-6 h-6 text-teal-300 mb-1" />
              <span className="text-sm font-bold text-gray-100 uppercase tracking-wider">
                {isBreathingActive ? breathPhase : 'Ready'}
              </span>
              <span className="text-xl font-extrabold text-teal-300 font-mono">
                {isBreathingActive ? `${countdown}s` : '4-7-8'}
              </span>
            </div>
          </div>

          <div className="text-xs text-gray-400 max-w-sm mb-4">
            {breathPhase === 'Inhale' && 'Inhale quietly through your nose for 4 seconds.'}
            {breathPhase === 'Hold' && 'Hold your breath calmly for 7 seconds.'}
            {breathPhase === 'Exhale' && 'Exhale completely through your mouth for 8 seconds.'}
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="primary"
              onClick={() => setIsBreathingActive((v) => !v)}
            >
              {isBreathingActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isBreathingActive ? 'Pause Session' : 'Start 4-7-8 Breath'}</span>
            </Button>
            {cycleCount > 0 && (
              <Badge color="teal">
                <CheckCircle2 className="w-3 h-3 mr-1 inline" />
                {cycleCount} Cycles Done
              </Badge>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
