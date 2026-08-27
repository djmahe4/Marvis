// frontend/src/features/ingest/IngestLibrary.tsx
// List of ingest items with type icons, delete action, and a Dispatch action
// opening the shared DispatchMenu.
import React, { useState } from 'react';
import { FileText, Image as ImageIcon, Link as LinkIcon, Trash2, Send } from 'lucide-react';
import Panel from '../../ui/Panel';
import Spinner from '../../ui/Spinner';
import EmptyState from '../../ui/EmptyState';
import ErrorState from '../../ui/ErrorState';
import DispatchMenu, { type DispatchAction } from '../../shell/DispatchMenu';
import { useIngestItems, useDeleteIngestItem, useDispatchIngestItem } from './hooks';
import type { IngestItem } from '../../types';

const KIND_ICON: Record<string, React.ReactNode> = {
  text: <FileText className="w-4 h-4" />,
  image: <ImageIcon className="w-4 h-4" />,
  url: <LinkIcon className="w-4 h-4" />,
  source_list: <LinkIcon className="w-4 h-4" />,
};

export const IngestLibrary: React.FC = () => {
  const { data: items, isLoading, isError } = useIngestItems();
  const deleteMutation = useDeleteIngestItem();
  const dispatchMutation = useDispatchIngestItem();
  const [activeItem, setActiveItem] = useState<IngestItem | null>(null);

  const handleDispatch = (action: DispatchAction, opts: { listId?: string; topic?: string }) => {
    if (!activeItem) return;
    dispatchMutation.mutate(
      { ingestId: activeItem.ingest_id, action, listId: opts.listId, topic: opts.topic },
      { onSettled: () => setActiveItem(null) },
    );
  };

  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (isLoading) return <Spinner />;
  if (isError) return <ErrorState message="Failed to load ingest items." />;
  if (!items || items.length === 0) return <EmptyState message="Nothing ingested yet." />;

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const isExpanded = expandedId === item.ingest_id;
        return (
          <Panel key={item.ingest_id} accent="blue" className="transition-all">
            <div
              onClick={() => setExpandedId((prev) => (prev === item.ingest_id ? null : item.ingest_id))}
              className="flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-blue-300 shrink-0">{KIND_ICON[item.kind]}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-200 truncate">
                    {item.title || item.url || item.kind}
                  </p>
                  <p className="text-xs text-gray-500">{item.kind} · {item.created_at}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button onClick={() => setActiveItem(item)} className="text-blue-300 hover:text-blue-200 p-1" title="Dispatch">
                  <Send className="w-4 h-4" />
                </button>
                <button
                  onClick={() => deleteMutation.mutate(item.ingest_id)}
                  className="text-red-400 hover:text-red-300 p-1"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {isExpanded && (
              <div className="mt-3 pt-3 border-t border-white/10 text-xs text-gray-300 space-y-2">
                {item.url && (() => {
                  const isSafeUrl = /^https?:\/\//i.test(item.url.trim());
                  return (
                    <p className="break-all font-mono text-teal-400">
                      <strong>URL:</strong>{' '}
                      {isSafeUrl ? (
                        <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {item.url}
                        </a>
                      ) : (
                        <span className="text-teal-300">{item.url}</span>
                      )}
                    </p>
                  );
                })()}
                {item.body && (
                  <div className="bg-black/40 p-2.5 rounded border border-white/5 font-mono whitespace-pre-wrap max-h-60 overflow-y-auto">
                    {item.body}
                  </div>
                )}
              </div>
            )}
          </Panel>
        );
      })}

      <DispatchMenu open={!!activeItem} onClose={() => setActiveItem(null)} onDispatch={handleDispatch} hasUrl={!!activeItem?.url} />
    </div>
  );
};

export default IngestLibrary;
