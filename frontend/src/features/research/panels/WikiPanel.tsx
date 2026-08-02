import React, { useState } from 'react';
import { BookOpen, Plus, Search, ChevronDown, ChevronRight } from 'lucide-react';
import { useWikiSearch, useWikiArticles, useCreateWikiArticle } from '../hooks';
import type { WikiArticle } from '../hooks';

export const WikiPanel: React.FC = () => {
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');

  const articlesQuery = useWikiArticles();
  const searchMutation = useWikiSearch();
  const createMutation = useCreateWikiArticle();

  const displayArticles: WikiArticle[] = searchMutation.data ?? articlesQuery.data ?? [];

  const handleSearch = () => {
    if (query.trim()) {
      searchMutation.mutate(query.trim());
    } else {
      articlesQuery.refetch();
    }
  };

  const handleCreate = () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    createMutation.mutate(
      { title: newTitle.trim(), content: newContent.trim(), links: [] },
      {
        onSuccess: () => {
          setNewTitle('');
          setNewContent('');
          setShowCreate(false);
          articlesQuery.refetch();
        },
      }
    );
  };

  return (
    <div className="glass-panel p-6 rounded-xl border border-indigo-500/30">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-400" />
          Research Wiki
        </h2>
        <button
          className="btn-glass px-3 py-1.5 text-sm flex items-center gap-1 border-indigo-500/40 text-indigo-300"
          onClick={() => setShowCreate((v) => !v)}
        >
          <Plus className="w-3.5 h-3.5" />
          New Article
        </button>
      </div>

      <div className="flex gap-2 mb-4">
        <input
          type="text"
          className="input-glass flex-1 text-sm"
          placeholder="Search wiki (Grover amplified)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
        <button
          className="btn-glass px-4 py-2 border-indigo-500/40 text-indigo-300"
          onClick={handleSearch}
          disabled={searchMutation.isPending}
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {showCreate && (
        <div className="bg-black/30 rounded-lg p-4 mb-4 space-y-3 border border-indigo-500/20">
          <input
            className="input-glass w-full text-sm"
            placeholder="Article title..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <textarea
            className="input-glass w-full h-24 resize-none text-sm font-mono"
            placeholder="Article content (markdown)..."
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              className="btn-primary px-4 py-1.5 text-sm"
              onClick={handleCreate}
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? 'Saving...' : 'Save Article'}
            </button>
            <button className="btn-glass px-4 py-1.5 text-sm" onClick={() => setShowCreate(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {displayArticles.length === 0 && !articlesQuery.isLoading && (
          <p className="text-xs text-gray-500">
            {query ? 'No articles matched.' : 'Wiki is empty - create the first article above.'}
          </p>
        )}
        {displayArticles.map((article) => (
          <div key={article.id} className="bg-black/30 rounded-lg border border-white/5">
            <button
              className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-200 hover:text-white"
              onClick={() => setExpandedId((id) => (id === article.id ? null : article.id))}
            >
              <span className="font-medium truncate text-left">{article.title}</span>
              <span className="flex items-center gap-2 shrink-0 ml-2">
                {article.score !== undefined && (
                  <span className="text-[10px] text-indigo-400 font-mono">
                    {(article.score * 100).toFixed(0)}%
                  </span>
                )}
                {expandedId === article.id ? (
                  <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                )}
              </span>
            </button>
            {expandedId === article.id && (
              <div className="px-3 pb-3">
                <pre className="text-xs text-gray-300 whitespace-pre-wrap font-mono bg-black/20 p-2 rounded border border-white/5">
                  {article.content}
                </pre>
                {article.links && article.links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {article.links.map((l) => (
                      <a
                        key={l}
                        href={l}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-indigo-400 underline decoration-dotted font-mono"
                      >
                        {l}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default WikiPanel;
