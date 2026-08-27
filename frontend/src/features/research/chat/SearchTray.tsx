import React from 'react';
import { X, Pin, ExternalLink } from 'lucide-react';
import { Badge } from '../../../ui';
import type { ChatTurnMeta } from './types';

interface SearchTrayProps {
  meta: ChatTurnMeta | null;
  pinned: boolean;
  onTogglePin: () => void;
  onDismiss: () => void;
}

/** Collapsible/dismissible/pinnable tray showing the latest grounded search
 * results -- surfaced from the StatusPill, never permanent screen real
 * estate. */
export const SearchTray: React.FC<SearchTrayProps> = ({ meta, pinned, onTogglePin, onDismiss }) => {
  if (!meta) return null;

  return (
    <div className="glass-panel absolute right-0 top-full mt-2 z-40 w-96 max-w-[90vw] rounded-xl border border-purple-500/30 p-4 shadow-xl">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-semibold text-gray-100">Background search results</h4>
        <div className="flex items-center gap-1">
          <button
            onClick={onTogglePin}
            className={`p-1 rounded hover:bg-white/10 ${pinned ? 'text-purple-400' : 'text-gray-500'}`}
            title={pinned ? 'Unpin' : 'Pin'}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
          <button onClick={onDismiss} className="p-1 rounded hover:bg-white/10 text-gray-500" title="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {meta.dork_queries && meta.dork_queries.length > 0 && (
        <div className="mb-2">
          <p className="text-[11px] text-gray-500 mb-1">Dorks generated</p>
          <div className="flex flex-wrap gap-1">
            {meta.dork_queries.map((q, i) => (
              <Badge key={i} color="purple">{q}</Badge>
            ))}
          </div>
        </div>
      )}

      {meta.citations && meta.citations.length > 0 ? (
        <ul className="space-y-1.5 max-h-64 overflow-y-auto">
          {meta.citations.map((c, i) => {
            const isSafeUri = c.uri && /^https?:\/\//i.test(c.uri);
            return (
              <li key={i} className="text-xs">
                {isSafeUri ? (
                  <a
                    href={c.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-400 hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    {c.title || c.domain}
                  </a>
                ) : (
                  <span className="text-teal-400 flex items-center gap-1">
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    {c.title || c.domain}
                  </span>
                )}
                <span className="text-gray-600 pl-4">{c.domain}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-gray-500">No citations returned for the last search.</p>
      )}
    </div>
  );
};

export default SearchTray;
