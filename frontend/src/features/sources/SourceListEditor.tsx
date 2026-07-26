// frontend/src/features/sources/SourceListEditor.tsx
// /sources/:id -- rename, add/remove URL entries, delete if not seed
// (handles the 409 on a seed delete gracefully).
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Trash2, Plus } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Field from '../../ui/Field';
import Badge from '../../ui/Badge';
import Spinner from '../../ui/Spinner';
import ErrorState from '../../ui/ErrorState';
import EmptyState from '../../ui/EmptyState';
import {
  useSourceList,
  useUpdateSourceList,
  useDeleteSourceList,
  useAddSourceListEntry,
  useRemoveSourceListEntry,
} from './hooks';

export const SourceListEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: list, isLoading, isError } = useSourceList(id);
  const updateMutation = useUpdateSourceList();
  const deleteMutation = useDeleteSourceList();
  const addEntryMutation = useAddSourceListEntry();
  const removeEntryMutation = useRemoveSourceListEntry();

  const [label, setLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (list) setLabel(list.label);
  }, [list]);

  if (isLoading) return <Spinner />;
  if (isError || !list) return <ErrorState message="Failed to load source list." />;

  const handleRename = () => {
    if (!id || label === list.label) return;
    updateMutation.mutate({ listId: id, payload: { label } });
  };

  const handleDelete = () => {
    if (!id) return;
    setDeleteError(null);
    deleteMutation.mutate(id, {
      onSuccess: () => navigate('/sources'),
      onError: () => setDeleteError('This is a seed list and cannot be deleted -- fork it instead.'),
    });
  };

  const handleAddUrl = () => {
    if (!id || !newUrl.trim()) return;
    addEntryMutation.mutate({ listId: id, url: newUrl.trim() }, { onSuccess: () => setNewUrl('') });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} onBlur={handleRename} disabled={list.is_seed} />
          {list.is_seed && <Badge color="blue">seed</Badge>}
        </div>
        {!list.is_seed && (
          <Button onClick={handleDelete} disabled={deleteMutation.isPending}>
            <Trash2 className="w-4 h-4 inline mr-1" /> Delete
          </Button>
        )}
      </div>
      {deleteError && <ErrorState message={deleteError} />}

      <Panel accent="blue" className="space-y-3">
        <h3 className="font-semibold text-gray-200">Entries</h3>
        {list.urls.length === 0 ? (
          <EmptyState message="No URLs yet." />
        ) : (
          <div className="space-y-2">
            {list.urls.map((url) => (
              <div key={url} className="flex items-center justify-between gap-2 text-sm border-b border-white/5 pb-1.5">
                <span className="text-gray-300 truncate">{url}</span>
                {!list.is_seed && (
                  <button
                    onClick={() => id && removeEntryMutation.mutate({ listId: id, url })}
                    className="text-red-400 hover:text-red-300 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {!list.is_seed && (
          <div className="flex gap-2 pt-2">
            <Field label="Add URL" className="flex-1">
              <Input value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://..." />
            </Field>
            <Button variant="primary" className="self-end" onClick={handleAddUrl} disabled={addEntryMutation.isPending}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
};

export default SourceListEditor;
