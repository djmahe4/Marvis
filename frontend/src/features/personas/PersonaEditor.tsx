// frontend/src/features/personas/PersonaEditor.tsx
// /personas/:id -- tabs: Identity | Beliefs | Evolution.
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Textarea from '../../ui/Textarea';
import Field from '../../ui/Field';
import Tabs from '../../ui/Tabs';
import Badge from '../../ui/Badge';
import Spinner from '../../ui/Spinner';
import ErrorState from '../../ui/ErrorState';
import EmptyState from '../../ui/EmptyState';
import {
  usePersona,
  useUpdatePersona,
  usePersonaBeliefs,
  usePersonaInteractions,
  usePersonaCompetence,
} from './hooks';

const TABS = [
  { id: 'identity', label: 'Identity' },
  { id: 'beliefs', label: 'Beliefs' },
  { id: 'evolution', label: 'Evolution' },
];

export const PersonaEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: persona, isLoading, isError } = usePersona(id);
  const updateMutation = useUpdatePersona();
  const [tab, setTab] = useState('identity');

  const [name, setName] = useState('');
  const [model, setModel] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  // null = automatic (compress only under TPM pressure); a number = always
  // compress this persona's prompts at that temperature (see
  // marvis/agents/orchestration.py::_run_task_background).
  const [autoCompress, setAutoCompress] = useState(true);
  const [compressionTemperature, setCompressionTemperature] = useState(0.7);

  useEffect(() => {
    if (persona) {
      setName(persona.name);
      setModel(persona.model);
      setSystemPrompt(persona.system_prompt);
      setAutoCompress(persona.compression_temperature === null);
      setCompressionTemperature(persona.compression_temperature ?? 0.7);
    }
  }, [persona]);

  if (isLoading) return <Spinner />;
  if (isError || !persona) return <ErrorState message="Failed to load persona." />;

  const save = () => {
    if (!id) return;
    updateMutation.mutate({
      personaId: id,
      payload: {
        name,
        model,
        system_prompt: systemPrompt,
        compression_temperature: autoCompress ? null : compressionTemperature,
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-100">{persona.name}</h2>
          <p className="text-sm text-gray-500">{persona.is_seed ? 'Seed persona (read-only source)' : 'User persona'}</p>
        </div>
        {persona.is_seed && <Badge color="purple">seed</Badge>}
      </div>

      <Tabs items={TABS} activeId={tab} onChange={setTab} />

      {tab === 'identity' && (
        <Panel accent="purple" className="space-y-4">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} disabled={persona.is_seed} />
          </Field>
          <Field label="Model">
            <Input value={model} onChange={(e) => setModel(e.target.value)} disabled={persona.is_seed} />
          </Field>
          <Field label="System prompt">
            <Textarea
              rows={8}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              disabled={persona.is_seed}
            />
          </Field>
          <div className="flex flex-wrap gap-1">
            {persona.capabilities.map((cap) => (
              <Badge key={cap} color="gray">{cap}</Badge>
            ))}
          </div>
          <Field label="PQDC compression">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={autoCompress}
                  disabled={persona.is_seed}
                  onChange={(e) => setAutoCompress(e.target.checked)}
                />
                Automatic (only compress under TPM pressure)
              </label>
              {!autoCompress && (
                <label className="flex items-center gap-2 text-sm text-gray-400">
                  Always compress at temperature
                  <input
                    type="range"
                    min={0.3}
                    max={1}
                    step={0.05}
                    value={compressionTemperature}
                    disabled={persona.is_seed}
                    onChange={(e) => setCompressionTemperature(Number(e.target.value))}
                  />
                  <span className="text-gray-300">{compressionTemperature.toFixed(2)}</span>
                </label>
              )}
            </div>
          </Field>
          {!persona.is_seed && (
            <Button variant="primary" onClick={save} disabled={updateMutation.isPending}>
              Save
            </Button>
          )}
        </Panel>
      )}

      {tab === 'beliefs' && <BeliefsTab personaId={id} />}
      {tab === 'evolution' && <EvolutionTab personaId={id} />}
    </div>
  );
};

const BeliefsTab: React.FC<{ personaId?: string }> = ({ personaId }) => {
  const { data: beliefs, isLoading } = usePersonaBeliefs(personaId);
  if (isLoading) return <Spinner />;
  const entries = Object.entries(beliefs ?? {});
  if (entries.length === 0) return <EmptyState message="No accumulated beliefs yet." />;
  return (
    <Panel accent="purple" className="space-y-3">
      {entries.map(([key, belief]) => (
        <div key={key} className="border-b border-white/5 pb-2 last:border-0">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-200">{key}</span>
            <Badge color="purple">{Math.round(belief.confidence * 100)}%</Badge>
          </div>
          <pre className="text-xs text-gray-500 whitespace-pre-wrap">{JSON.stringify(belief.value, null, 2)}</pre>
        </div>
      ))}
    </Panel>
  );
};

const EvolutionTab: React.FC<{ personaId?: string }> = ({ personaId }) => {
  const { data: interactions, isLoading: loadingInteractions } = usePersonaInteractions(personaId);
  const { data: competence, isLoading: loadingCompetence } = usePersonaCompetence(personaId);
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Panel accent="purple">
        <h3 className="font-semibold text-gray-200 mb-3">Competence</h3>
        {loadingCompetence ? (
          <Spinner />
        ) : !competence || competence.length === 0 ? (
          <EmptyState message="No competence data yet." />
        ) : (
          <div className="space-y-2">
            {competence.map((c) => (
              <div key={c.topic} className="flex items-center justify-between text-sm">
                <span className="text-gray-300">{c.topic}</span>
                <span className="text-gray-500">{(c.score * 100).toFixed(0)}% ({c.samples} samples)</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Panel accent="purple">
        <h3 className="font-semibold text-gray-200 mb-3">Interaction log</h3>
        {loadingInteractions ? (
          <Spinner />
        ) : !interactions || interactions.length === 0 ? (
          <EmptyState message="No interactions logged yet." />
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {interactions.map((i) => (
              <div key={i.seq} className="text-xs text-gray-400 border-b border-white/5 pb-1.5 last:border-0">
                <span className="text-gray-300">{i.kind}</span> {i.topic && <span>· {i.topic}</span>}
                <div className="text-gray-600">{i.created_at}</div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};

export default PersonaEditor;
