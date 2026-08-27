import React, { useState } from 'react';
import { Send, Search } from 'lucide-react';
import MentionInput from '../../../ui/MentionInput';

interface ChatComposerProps {
  onSend: (message: string, useSearch: boolean) => void;
  sending: boolean;
}

/** Bottom input for the chat stage. `@` pulls in wiki vault docs via the
 * shared MentionInput; the search toggle decides whether this turn runs the
 * one-shot dork+ground pass. */
export const ChatComposer: React.FC<ChatComposerProps> = ({ onSend, sending }) => {
  const [value, setValue] = useState('');
  const [useSearch, setUseSearch] = useState(false);

  const submit = () => {
    if (!value.trim() || sending) return;
    onSend(value.trim(), useSearch);
    setValue('');
  };

  return (
    <div className="glass-panel rounded-xl border border-white/10 p-3 flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <MentionInput
          className="input-glass flex-1"
          placeholder="Ask, explore, or run a background search... (@ for wiki mentions)"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button
          onClick={submit}
          disabled={sending || !value.trim()}
          className="btn-primary px-4 py-2 flex items-center gap-1 disabled:opacity-40"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={useSearch}
          onChange={(e) => setUseSearch(e.target.checked)}
          className="accent-purple-500"
        />
        <Search className="w-3.5 h-3.5" />
        Run background Google search (dorking + grounding) for this message
      </label>
    </div>
  );
};

export default ChatComposer;
