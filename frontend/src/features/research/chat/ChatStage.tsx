import React, { useEffect, useRef } from 'react';
import { Compass, Sparkles } from 'lucide-react';
import { Spinner, EmptyState } from '../../../ui';
import ChatMessage from './ChatMessage';
import ChatComposer from './ChatComposer';
import type { ChatTurn } from './types';

const SUGGESTED_PROMPTS = [
  'Run a background dork sweep on the latest phishing-kit trends',
  'Cross-reference my saved sources for overlapping themes',
  'Explore contrarian signals I might be missing',
];

interface ChatStageProps {
  turns: ChatTurn[];
  isLoading: boolean;
  sending: boolean;
  selectedTurnIds: Set<string>;
  onToggleSelect: (turnId: string) => void;
  onSend: (message: string, useSearch: boolean) => void;
}

export const ChatStage: React.FC<ChatStageProps> = ({
  turns,
  isLoading,
  sending,
  selectedTurnIds,
  onToggleSelect,
  onSend,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto px-1 py-4 space-y-4">
        {isLoading && <Spinner label="Loading conversation..." />}

        {!isLoading && turns.length === 0 && (
          <EmptyState
            icon={<Compass className="w-8 h-8 opacity-50" />}
            message="Start a conversation, or try one of these:"
            action={
              <div className="flex flex-col gap-2 mt-2 w-full max-w-md">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => onSend(prompt, true)}
                    className="btn-glass text-left px-4 py-2 text-sm flex items-center gap-2"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    {prompt}
                  </button>
                ))}
              </div>
            }
          />
        )}

        {turns.map((turn) => (
          <ChatMessage
            key={turn.turn_id}
            turn={turn}
            selected={selectedTurnIds.has(turn.turn_id)}
            onToggleSelect={() => onToggleSelect(turn.turn_id)}
          />
        ))}
        {sending && <Spinner label="Thinking..." />}
        <div ref={bottomRef} />
      </div>

      <div className="pt-2">
        <ChatComposer onSend={onSend} sending={sending} />
      </div>
    </div>
  );
};

export default ChatStage;
