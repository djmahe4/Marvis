// frontend/src/features/sources/SourceListManager.tsx
// /sources -- seed gallery of the 9 DEFAULT_SOURCE_LISTS as read-only
// example cards with Adopt (fork), plus a "my lists" section.
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Library, Plus } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Field from '../../ui/Field';
import Modal from '../../ui/Modal';
import Badge from '../../ui/Badge';
import Spinner from '../../ui/Spinner';
import EmptyState from '../../ui/EmptyState';
import ErrorState from '../../ui/ErrorState';
import { useSourceLists, useForkSourceList, useCreateSourceList } from './hooks';

export const SourceListManager: React.FC = () => {
  const navigate = useNavigate();
  const { data: lists, isLoading, isError } = useSourceLists();
  const forkMutation = useForkSourceList();
  const createMutation = useCreateSourceList();
  const [createOpen, setCreateOpen] = useState(false);
  const [label, setLabel] = useState('');

  const seedLists = lists?.filter((l) => l.is_seed) ?? [];
  const myLists = lists?.filter((l) => !l.is_seed) ?? [];

  const handleFork = (listId: string, baseLabel: string) => {
    const newLabel = window.prompt('Name for the adopted list:', `${baseLabel} (mine)`);
    if (!newLabel) return;
    forkMutation.mutate({ listId, newLabel }, { onSuccess: (list) => navigate(`/sources/${list.list_id}`) });
  };

  const handleCreate = () => {
    if (!label.trim()) return;
    createMutation.mutate(
      { label },
      { onSuccess: (list) => { setCreateOpen(false); setLabel(''); navigate(`/sources/${list.list_id}`); } },
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-100">Source Lists</h2>
          <p className="text-sm text-gray-500">What you follow.</p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4 inline mr-1" /> New list
        </Button>
      </div>

      {isLoading && <Spinner />}
      {isError && <ErrorState message="Failed to load source lists." />}

      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Seed examples</h3>
        {!isLoading && seedLists.length === 0 ? (
          <EmptyState icon={<Library className="w-8 h-8 opacity-50" />} message="No seed lists." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {seedLists.map((list) => (
              <Panel key={list.list_id} accent="blue" className="flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <h4 className="font-semibold text-gray-100">{list.label}</h4>
                  <Badge color="blue">seed</Badge>
                </div>
                <p className="text-xs text-gray-500">{list.urls.length} urls</p>
                <Button onClick={() => handleFork(list.list_id, list.label)} className="mt-auto">Adopt</Button>
              </Panel>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">My lists</h3>
        {!isLoading && myLists.length === 0 ? (
          <EmptyState message="No user lists yet -- adopt a seed or create one." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myLists.map((list) => (
              <Panel
                key={list.list_id}
                accent="blue"
                className="cursor-pointer hover:border-blue-400/60"
                onClick={() => navigate(`/sources/${list.list_id}`)}
              >
                <h4 className="font-semibold text-gray-100">{list.label}</h4>
                <p className="text-xs text-gray-500 mt-1">{list.urls.length} urls</p>
              </Panel>
            ))}
          </div>
        )}
      </section>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New source list">
        <div className="space-y-4">
          <Field label="Label"><Input value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
          <Button variant="primary" onClick={handleCreate} disabled={createMutation.isPending}>Create</Button>
        </div>
      </Modal>
    </div>
  );
};

export default SourceListManager;
