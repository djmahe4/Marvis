// frontend/src/features/home/HomeScreen.tsx
// / -- narrates the pipeline spine: Ingest -> Sources -> Personas -> Circuits
// -> Research -> Knowledge, with links into each surface and light stat
// counts pulled from the same hooks each surface already uses.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Inbox, Library, Users, Cpu, Telescope, BookOpen, ArrowRight } from 'lucide-react';
import Panel from '../../ui/Panel';
import StatTile from '../../ui/StatTile';
import { useIngestItems } from '../ingest/hooks';
import { useSourceLists } from '../sources/hooks';
import { usePersonas } from '../personas/hooks';
import { useCircuits } from '../circuits/hooks';
import QuantumPrimerDemo from './QuantumPrimerDemo';

const STEPS = [
  { to: '/ingest', label: 'Ingest', hint: 'bring anything in', icon: Inbox, accent: 'blue' as const },
  { to: '/sources', label: 'Sources', hint: 'what you follow', icon: Library, accent: 'blue' as const },
  { to: '/personas', label: 'Personas', hint: 'who thinks', icon: Users, accent: 'purple' as const },
  { to: '/circuits', label: 'Circuits', hint: 'how they think', icon: Cpu, accent: 'green' as const },
  { to: '/research', label: 'Research', hint: 'run it', icon: Telescope, accent: 'teal' as const },
  { to: '/knowledge', label: 'Knowledge', hint: 'keep it', icon: BookOpen, accent: 'blue' as const },
];

export const HomeScreen: React.FC = () => {
  const navigate = useNavigate();
  const { data: ingestItems } = useIngestItems();
  const { data: sourceLists } = useSourceLists();
  const { data: personas } = usePersonas();
  const { data: circuits } = useCircuits();

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-gray-100">Marvis</h2>
        <p className="text-sm text-gray-500">Quantum-Inspired Agentic Intelligence Platform.</p>
      </div>

      <div className="flex items-center flex-wrap gap-2">
        {STEPS.map((step, idx) => (
          <React.Fragment key={step.to}>
            <Panel
              accent={step.accent}
              className="cursor-pointer hover:brightness-125 flex items-center gap-3 py-3"
              onClick={() => navigate(step.to)}
            >
              <step.icon className="w-5 h-5" />
              <div>
                <div className="font-semibold text-gray-100">{step.label}</div>
                <div className="text-xs text-gray-500">{step.hint}</div>
              </div>
            </Panel>
            {idx < STEPS.length - 1 && <ArrowRight className="w-4 h-4 text-gray-600 shrink-0" />}
          </React.Fragment>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatTile label="Ingest items" value={ingestItems?.length ?? '-'} />
        <StatTile label="Source lists" value={sourceLists?.length ?? '-'} />
        <StatTile label="Personas" value={personas?.length ?? '-'} />
        <StatTile label="Circuits" value={circuits?.length ?? '-'} />
      </div>

      {/* Interactive Quantum Computing & Reasoning Primer */}
      <QuantumPrimerDemo />
    </div>
  );
};

export default HomeScreen;
