import React, { useState } from 'react';
import { Modal, Button, Input, Field } from '../../../ui';
import { useWikiVault } from '../../wiki/hooks';

interface SaveEntryDialogProps {
  open: boolean;
  onClose: () => void;
  selectedCount: number;
  onSave: (vars: { title: string; folder: string; tags: string[] }) => void;
  saving: boolean;
}

/** "Save this research?" -- gentle post-exchange prompt with a folder
 * picker and strongly-suggested tags (min 1-2), per the design note that
 * saving should feel rewarding and organised. */
export const SaveEntryDialog: React.FC<SaveEntryDialogProps> = ({ open, onClose, selectedCount, onSave, saving }) => {
  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState('Research');
  const [tagsInput, setTagsInput] = useState('');
  const vaultQuery = useWikiVault();

  const tags = tagsInput
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const handleSave = () => {
    if (!title.trim() || tags.length === 0) return;
    onSave({ title: title.trim(), folder: folder.trim() || '/', tags });
    setTitle('');
    setTagsInput('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Save this research?">
      <div className="space-y-4">
        <p className="text-xs text-gray-500">
          {selectedCount > 0
            ? `${selectedCount} selected message(s) will be saved.`
            : 'The whole conversation will be saved (select messages in the chat to save only some).'}
        </p>

        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Phishing kit trends Q3" />
        </Field>

        <Field label="Folder">
          <Input value={folder} onChange={(e) => setFolder(e.target.value)} list="vault-folders" />
          <datalist id="vault-folders">
            {(vaultQuery.data?.folders ?? []).map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </Field>

        <Field label="Tags (1-2 strongly suggested, comma-separated)">
          <Input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="phishing, threat-intel" />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave} disabled={saving || !title.trim() || tags.length === 0}>
            {saving ? 'Saving...' : 'Save to Vault'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default SaveEntryDialog;
