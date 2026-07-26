// frontend/src/features/ingest/IngestComposer.tsx
// A form: paste text, paste/drop an image, paste a URL, with title/session_id
// fields, POSTs multipart to /api/v1/ingest.
import React, { useState } from 'react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Textarea from '../../ui/Textarea';
import Field from '../../ui/Field';
import Tabs from '../../ui/Tabs';
import { useCreateIngestItem } from './hooks';
import type { IngestKind } from '../../types';

const KIND_TABS = [
  { id: 'text', label: 'Text' },
  { id: 'url', label: 'URL' },
  { id: 'image', label: 'Image' },
];

export const IngestComposer: React.FC = () => {
  const [kind, setKind] = useState<IngestKind>('text');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const createMutation = useCreateIngestItem();

  const handleSubmit = () => {
    createMutation.mutate(
      { kind, title: title || undefined, text: text || undefined, url: url || undefined, file: file ?? undefined },
      {
        onSuccess: () => {
          setTitle('');
          setText('');
          setUrl('');
          setFile(null);
        },
      },
    );
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (kind !== 'image') return;
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith('image/'));
    const pasted = item?.getAsFile();
    if (pasted) setFile(pasted);
  };

  return (
    <Panel accent="blue" className="space-y-4" onPaste={handlePaste}>
      <Tabs items={KIND_TABS} activeId={kind} onChange={(id) => setKind(id as IngestKind)} />
      <Field label="Title (optional)"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      {kind === 'text' && (
        <Field label="Text"><Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      )}
      {kind === 'url' && (
        <Field label="URL"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." /></Field>
      )}
      {kind === 'image' && (
        <Field label="Image" hint="Paste from clipboard or choose a file.">
          <div
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files[0];
              if (dropped) setFile(dropped);
            }}
            onDragOver={(e) => e.preventDefault()}
            className="input-glass flex items-center justify-between gap-2"
          >
            <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {file && <span className="text-xs text-gray-400">{file.name}</span>}
          </div>
        </Field>
      )}
      <Button
        variant="primary"
        onClick={handleSubmit}
        disabled={createMutation.isPending || (kind === 'text' && !text) || (kind === 'url' && !url) || (kind === 'image' && !file)}
      >
        Bring it in
      </Button>
      {createMutation.isError && <p className="text-sm text-red-400">Failed to ingest.</p>}
    </Panel>
  );
};

export default IngestComposer;
