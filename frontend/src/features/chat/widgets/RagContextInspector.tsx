import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileText, ExternalLink, Database, Layers } from 'lucide-react';
import { Badge } from '../../../ui';

export interface RagChunk {
  id: string | number;
  text: string;
  similarity: number; // 0.0 - 1.0 or percentage
  source_title?: string;
  source_url?: string;
  page_number?: number;
  collection?: string;
}

interface RagContextInspectorProps {
  chunks?: RagChunk[];
  query?: string;
  className?: string;
}

export const RagContextInspector: React.FC<RagContextInspectorProps> = ({
  chunks = [],
  query,
  className = '',
}) => {
  const [expandedId, setExpandedId] = useState<string | number | null>(null);

  const toggleChunk = (id: string | number) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const getScoreColor = (score: number) => {
    const norm = score > 1 ? score / 100 : score;
    if (norm >= 0.8) return 'green';
    if (norm >= 0.6) return 'blue';
    if (norm >= 0.4) return 'amber';
    return 'gray';
  };

  const handleLinkClick = (e: React.MouseEvent, url: string) => {
    e.stopPropagation();
    e.preventDefault();

    if (url.startsWith('wiki://')) {
      const cleanPath = url.replace('wiki://', '').replace('vault/', '');
      window.location.href = `/wiki?page=${encodeURIComponent(cleanPath)}`;
      return;
    }

    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        alert(`Blocked link with unsafe protocol: ${parsed.protocol}`);
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      alert(`Invalid target URL: ${url}`);
    }
  };

  return (
    <div className={`glass-panel rounded-xl border border-purple-500/20 p-4 bg-gray-900/70 ${className}`}>
      <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-purple-400" />
          <span className="text-sm font-semibold text-gray-200">RAG Context Inspector</span>
          <Badge color="purple">{chunks.length} chunks</Badge>
        </div>
        {query && (
          <span className="text-xs text-gray-400 truncate max-w-xs" title={query}>
            Query: &ldquo;{query}&rdquo;
          </span>
        )}
      </div>

      {chunks.length === 0 ? (
        <div className="text-xs text-gray-500 italic py-2 text-center">
          No retrieval chunks available for this response.
        </div>
      ) : (
        <div className="space-y-2.5">
          {chunks.map((chunk, idx) => {
            const isExpanded = expandedId === chunk.id;
            const scorePercent = Math.round((chunk.similarity > 1 ? chunk.similarity : chunk.similarity * 100));

            return (
              <div
                key={chunk.id ?? idx}
                className="glass-panel rounded-lg border border-white/10 overflow-hidden text-xs transition-all hover:border-purple-500/30"
              >
                <div
                  onClick={() => toggleChunk(chunk.id ?? idx)}
                  className="flex items-center justify-between p-2.5 cursor-pointer bg-white/[0.02] hover:bg-white/[0.05]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                    )}
                    <FileText className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="font-medium text-gray-300 truncate">
                      {chunk.source_title || `Source Chunk #${idx + 1}`}
                    </span>
                    {chunk.page_number && (
                      <span className="text-[10px] text-gray-400 bg-white/5 px-1.5 py-0.5 rounded">
                        p. {chunk.page_number}
                      </span>
                    )}
                    {chunk.collection && (
                      <span className="text-[10px] text-purple-400/80 bg-purple-500/10 px-1.5 py-0.5 rounded flex items-center gap-1">
                        <Layers className="w-2.5 h-2.5" />
                        {chunk.collection}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Badge color={getScoreColor(chunk.similarity)}>
                      {scorePercent}% match
                    </Badge>
                    {chunk.source_url && (
                      <button
                        type="button"
                        onClick={(e) => handleLinkClick(e, chunk.source_url!)}
                        className="text-gray-400 hover:text-purple-300 p-1"
                        title={chunk.source_url.startsWith('wiki://') ? 'Open Local Wiki Vault' : `Open Source (${chunk.source_url})`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-3 bg-black/40 border-t border-white/5 text-gray-300 space-y-2">
                    <div className="text-xs leading-relaxed whitespace-pre-wrap font-mono text-gray-300 bg-black/50 p-2.5 rounded border border-white/5">
                      {chunk.text}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
