import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Search, Sparkles } from 'lucide-react';
import { Badge, Markdown } from '../../../ui';
import type { ChatTurn } from './types';

interface ChatMessageProps {
  turn: ChatTurn;
  selected: boolean;
  onToggleSelect: () => void;
}

/** One chat turn. Assistant turns that used search carry a collapsed
 * "How this was answered" disclosure -- dork queries, what Google actually
 * ran, citations, tokens, model, chaos temperature -- the transparency fix
 * for "there is lack of transparency". */
export const ChatMessage: React.FC<ChatMessageProps> = ({ turn, selected, onToggleSelect }) => {
  const [showDetail, setShowDetail] = useState(false);
  const isUser = turn.role === 'user';
  const meta = turn.meta;

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-2xl ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1.5`}>
        <div
          className={`rounded-2xl px-4 py-3 text-sm ${
            isUser ? 'bg-purple-600/30 border border-purple-500/30 text-gray-100' : 'glass-panel border-white/10 text-gray-200'
          }`}
        >
          <Markdown text={turn.content} />
        </div>

        <div className="flex items-center gap-2 px-1">
          <label className="flex items-center gap-1 text-[11px] text-gray-500 cursor-pointer">
            <input type="checkbox" checked={selected} onChange={onToggleSelect} className="accent-purple-500" />
            select
          </label>
          <span className="text-[11px] text-gray-600">{new Date(turn.created_at).toLocaleTimeString()}</span>

          {meta && (
            <button
              onClick={() => setShowDetail((v) => !v)}
              className="flex items-center gap-1 text-[11px] text-purple-400 hover:text-purple-300"
            >
              {showDetail ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              How this was answered
            </button>
          )}
        </div>

        {meta && showDetail && (
          <div className="glass-panel rounded-lg border border-purple-500/20 p-3 text-xs space-y-2 w-full">
            {meta.dork_queries && meta.dork_queries.length > 0 && (
              <div>
                <p className="text-gray-400 mb-1 flex items-center gap-1">
                  <Search className="w-3 h-3" /> Dork queries generated
                </p>
                <div className="flex flex-wrap gap-1">
                  {meta.dork_queries.map((q, i) => (
                    <Badge key={i} color="purple">{q}</Badge>
                  ))}
                </div>
              </div>
            )}
            {meta.executed_queries && meta.executed_queries.length > 0 && (
              <div>
                <p className="text-gray-400 mb-1">Google actually ran</p>
                <div className="flex flex-wrap gap-1">
                  {meta.executed_queries.map((q, i) => (
                    <Badge key={i} color="blue">{q}</Badge>
                  ))}
                </div>
              </div>
            )}
            {meta.citations && meta.citations.length > 0 && (
              <div>
                <p className="text-gray-400 mb-1">Grounded citations</p>
                <ul className="space-y-1">
                  {meta.citations.map((c, i) => {
                    const isSafeUri = c.uri && /^https?:\/\//i.test(c.uri);
                    return (
                      <li key={i}>
                        {isSafeUri ? (
                          <a href={c.uri} target="_blank" rel="noopener noreferrer" className="text-teal-400 hover:underline">
                            {c.title || c.domain}
                          </a>
                        ) : (
                          <span className="text-teal-400">{c.title || c.domain}</span>
                        )}
                        <span className="text-gray-600"> · {c.domain}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div className="flex items-center gap-3 text-gray-500 pt-1 border-t border-white/5">
              {meta.model && <span className="flex items-center gap-1"><Sparkles className="w-3 h-3" />{meta.model}</span>}
              {typeof meta.temperature === 'number' && <span>temp {meta.temperature.toFixed(2)}</span>}
              {meta.usage?.total !== undefined && <span>{meta.usage.total.toLocaleString()} tokens</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
