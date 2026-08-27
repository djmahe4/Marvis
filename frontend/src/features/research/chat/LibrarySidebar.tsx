import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FolderOpen, Plus, Tag, FileText } from 'lucide-react';
import { Badge, Spinner } from '../../../ui';
import { useSessions } from '../hooks';
import type { SessionSummary } from '../types';
import { useWikiVault, type WikiDocument } from '../../wiki/hooks';
import { useWikiVaultTags } from './hooks';

interface LibrarySidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
}

/** Collapsible left library: research threads (sessions) + the durable
 * Wiki Vault entries saved from them, filterable by tag -- makes the
 * library visibly grow, per the "saving becomes rewarding" design goal. */
export const LibrarySidebar: React.FC<LibrarySidebarProps> = ({
  collapsed,
  onToggleCollapsed,
  activeSessionId,
  onSelectSession,
  onCreateSession,
}) => {
  const sessionsQuery = useSessions();
  const vaultQuery = useWikiVault();
  const tagsQuery = useWikiVaultTags();
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const docs = vaultQuery.data?.documents ?? [];
    if (!activeTagFilter) return docs;
    return docs.filter((d: WikiDocument) => {
      const tags = d.frontmatter?.tags;
      return Array.isArray(tags) ? tags.includes(activeTagFilter) : tags === activeTagFilter;
    });
  }, [vaultQuery.data, activeTagFilter]);

  const recentSaveCount = vaultQuery.data?.documents.length ?? 0;

  if (collapsed) {
    return (
      <div className="w-10 shrink-0 flex flex-col items-center py-4 border-r border-white/10">
        <button onClick={onToggleCollapsed} className="text-gray-500 hover:text-gray-200 p-1">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="w-72 shrink-0 flex flex-col border-r border-white/10 h-full min-h-0">
      <div className="flex items-center justify-between px-3 py-3 border-b border-white/10">
        <span className="text-sm font-semibold text-gray-200">Library</span>
        <button onClick={onToggleCollapsed} className="text-gray-500 hover:text-gray-200 p-1">
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-6">
        <section>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs uppercase tracking-wider text-gray-500">Threads</h3>
            <button onClick={onCreateSession} className="text-gray-500 hover:text-purple-400" title="New Research">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {sessionsQuery.isLoading && <Spinner label="Loading..." />}
          <div className="space-y-1">
            {(sessionsQuery.data ?? []).map((s: SessionSummary) => (
              <button
                key={s.session_id}
                onClick={() => onSelectSession(s.session_id)}
                className={`w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center gap-2 truncate ${
                  activeSessionId === s.session_id
                    ? 'bg-purple-500/20 text-purple-200 border border-purple-500/30'
                    : 'text-gray-400 hover:bg-white/5'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{s.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs uppercase tracking-wider text-gray-500">
              Saved Research ({recentSaveCount})
            </h3>
          </div>

          {(tagsQuery.data ?? []).length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2">
              <button onClick={() => setActiveTagFilter(null)}>
                <Badge color={activeTagFilter === null ? 'purple' : 'gray'}>all</Badge>
              </button>
              {(tagsQuery.data ?? []).map((tag) => (
                <button key={tag} onClick={() => setActiveTagFilter(tag)}>
                  <Badge color={activeTagFilter === tag ? 'purple' : 'gray'}>{tag}</Badge>
                </button>
              ))}
            </div>
          )}

          {vaultQuery.isLoading && <Spinner label="Loading..." />}
          <div className="space-y-1">
            {filteredDocs.map((doc: WikiDocument) => (
              <div key={doc.id} className="px-2 py-1.5 rounded-lg text-xs text-gray-400 hover:bg-white/5">
                <div className="flex items-center gap-2 truncate">
                  <FileText className="w-3.5 h-3.5 shrink-0 text-teal-400" />
                  <span className="truncate">{doc.title}</span>
                </div>
                {Array.isArray(doc.frontmatter?.tags) && doc.frontmatter.tags.length > 0 && (
                  <div className="flex items-center gap-1 mt-1 pl-5">
                    <Tag className="w-3 h-3 text-gray-600" />
                    <span className="text-[10px] text-gray-600 truncate">
                      {(doc.frontmatter.tags as string[]).join(', ')}
                    </span>
                  </div>
                )}
              </div>
            ))}
            {filteredDocs.length === 0 && !vaultQuery.isLoading && (
              <p className="text-xs text-gray-600 px-2">No saved research yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default LibrarySidebar;
