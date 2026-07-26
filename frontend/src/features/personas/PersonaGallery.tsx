// frontend/src/features/personas/PersonaGallery.tsx
// List view at /personas -- seed personas render as read-only "example"
// cards with an Adopt/Fork action (plan's "Seeds render as examples").
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Plus, Eye } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Badge from '../../ui/Badge';
import Input from '../../ui/Input';
import Modal from '../../ui/Modal';
import Field from '../../ui/Field';
import Spinner from '../../ui/Spinner';
import EmptyState from '../../ui/EmptyState';
import ErrorState from '../../ui/ErrorState';
import type { Persona } from '../../types';
import { usePersonas, useForkPersona, useCreatePersona } from './hooks';

export const PersonaGallery: React.FC = () => {
  const navigate = useNavigate();
  const { data: personas, isLoading, isError } = usePersonas();
  const forkMutation = useForkPersona();
  const createMutation = useCreatePersona();
  const [createOpen, setCreateOpen] = useState(false);
  const [previewPersona, setPreviewPersona] = useState<Persona | null>(null);
  const [name, setName] = useState('');
  const [model, setModel] = useState('gemini-2.0-flash');

  const handleFork = (personaId: string, baseName: string) => {
    const newName = window.prompt('Name for the forked persona:', `${baseName} (copy)`);
    if (!newName) return;
    forkMutation.mutate(
      { personaId, newName },
      { onSuccess: (persona) => navigate(`/personas/${persona.persona_id}`) },
    );
  };

  const handleCreate = () => {
    if (!name.trim()) return;
    createMutation.mutate(
      { name, model },
      {
        onSuccess: (persona) => {
          setCreateOpen(false);
          setName('');
          navigate(`/personas/${persona.persona_id}`);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-100">Personas</h2>
          <p className="text-sm text-gray-500">Who thinks. Seeds are read-only examples -- fork one to make it yours.</p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4 inline mr-1" /> New persona
        </Button>
      </div>

      {isLoading && <Spinner />}
      {isError && <ErrorState message="Failed to load personas." />}
      {!isLoading && !isError && (!personas || personas.length === 0) && (
        <EmptyState icon={<Users className="w-8 h-8 opacity-50" />} message="No personas yet." />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {personas?.map((persona) => (
          <Panel key={persona.persona_id} accent="purple" className="flex flex-col gap-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-100">{persona.name}</h3>
                <p className="text-xs text-gray-500">{persona.model}</p>
              </div>
              {persona.is_seed && <Badge color="purple">seed</Badge>}
            </div>
            <p className="text-sm text-gray-400 line-clamp-3">{persona.system_prompt || 'No system prompt set.'}</p>
            <div className="flex flex-wrap gap-1">
              {persona.capabilities.map((cap) => (
                <Badge key={cap} color="gray">{cap}</Badge>
              ))}
            </div>
            <div className="flex gap-2 mt-auto pt-2">
              <Button onClick={() => setPreviewPersona(persona)}>
                <Eye className="w-3.5 h-3.5 inline mr-1" /> Preview Prompt
              </Button>
              {persona.is_seed ? (
                <Button onClick={() => handleFork(persona.persona_id, persona.name)}>Adopt / Fork</Button>
              ) : (
                <Button onClick={() => navigate(`/personas/${persona.persona_id}`)}>Edit</Button>
              )}
            </div>
          </Panel>
        ))}
      </div>

      {/* Prompt Preview Modal */}
      <Modal open={!!previewPersona} onClose={() => setPreviewPersona(null)} title={previewPersona ? `Persona Prompt: ${previewPersona.name}` : ''}>
        {previewPersona && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <span>Model: <strong className="text-gray-200">{previewPersona.model}</strong></span>
              <span>•</span>
              <span>Type: <strong className="text-gray-200">{previewPersona.is_seed ? 'Seed Persona' : 'User Persona'}</strong></span>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-400 mb-1 block">System Prompt</label>
              <pre className="text-xs text-gray-200 bg-gray-900/80 p-3 rounded border border-gray-700 font-mono whitespace-pre-wrap max-h-96 overflow-y-auto">
                {previewPersona.system_prompt || 'No system prompt specified.'}
              </pre>
            </div>
            {previewPersona.capabilities.length > 0 && (
              <div>
                <label className="text-xs font-semibold text-gray-400 mb-1 block">Capabilities</label>
                <div className="flex flex-wrap gap-1">
                  {previewPersona.capabilities.map((cap) => (
                    <Badge key={cap} color="purple">{cap}</Badge>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end pt-2">
              <Button onClick={() => setPreviewPersona(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New persona">
        <div className="space-y-4">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Model"><Input value={model} onChange={(e) => setModel(e.target.value)} /></Field>
          <Button variant="primary" onClick={handleCreate} disabled={createMutation.isPending}>
            Create
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default PersonaGallery;
