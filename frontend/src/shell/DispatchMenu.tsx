// frontend/src/shell/DispatchMenu.tsx
// Shared "Analyze with..." affordance: every surface (ingest item, source
// list, cluster) offers the same dispatch flow. Per the plan this is meant
// to become "pick personas -> pick/attach circuit -> run"; today's backend
// dispatch action set (analyze | add_to_list | seed_circuit, see
// marvis/api/routers/ingest.py::dispatch_ingest_item) doesn't yet expose a
// persona/circuit picker on the wire, so this menu covers the full action
// surface that exists now and is the single place a richer picker gets
// added later without touching every call site.
import React, { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Select from '../ui/Select';
import Input from '../ui/Input';
import Field from '../ui/Field';
import { useSourceLists } from '../features/sources/hooks';

export type DispatchAction = 'analyze' | 'add_to_list' | 'seed_circuit';

interface DispatchMenuProps {
  open: boolean;
  onClose: () => void;
  onDispatch: (action: DispatchAction, opts: { listId?: string; topic?: string }) => void;
  hasUrl?: boolean;
}

export const DispatchMenu: React.FC<DispatchMenuProps> = ({ open, onClose, onDispatch, hasUrl = true }) => {
  const { data: lists } = useSourceLists();
  const [topic, setTopic] = useState('');
  const [listId, setListId] = useState('');

  return (
    <Modal open={open} onClose={onClose} title="Dispatch">
      <div className="space-y-4">
        <Field label="Analyze" hint="Send to the task orchestrator now.">
          <div className="flex gap-2">
            <Input placeholder="Topic (optional)" value={topic} onChange={(e) => setTopic(e.target.value)} />
            <Button variant="primary" onClick={() => onDispatch('analyze', { topic: topic || undefined })}>
              Analyze
            </Button>
          </div>
        </Field>
        {hasUrl && (
          <Field label="Add to source list">
            <div className="flex gap-2">
              <Select value={listId} onChange={(e) => setListId(e.target.value)}>
                <option value="">Choose a list...</option>
                {lists?.map((l) => (
                  <option key={l.list_id} value={l.list_id}>{l.label}</option>
                ))}
              </Select>
              <Button onClick={() => listId && onDispatch('add_to_list', { listId })} disabled={!listId}>
                Add
              </Button>
            </div>
          </Field>
        )}
        <Field label="Seed circuit" hint="Not implemented on the backend yet.">
          <Button onClick={() => onDispatch('seed_circuit', {})}>Seed circuit</Button>
        </Field>
      </div>
    </Modal>
  );
};

export default DispatchMenu;
