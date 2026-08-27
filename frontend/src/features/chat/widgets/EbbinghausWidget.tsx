import React, { useState } from 'react';
import { RotateCw, Star, Layers, Calendar, CheckCircle } from 'lucide-react';
import { Badge, Button } from '../../../ui';

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  repetition?: number;
  interval?: number; // in days
  easeFactor?: number; // SM-2 EF, e.g. 2.5
  nextReviewDate?: string;
  deckName?: string;
}

interface EbbinghausWidgetProps {
  cards?: Flashcard[];
  deck?: Flashcard[];
  onRateCard?: (cardId: string, rating: number) => void;
  className?: string;
}

export const EbbinghausWidget: React.FC<EbbinghausWidgetProps> = ({
  cards: propCards,
  deck,
  onRateCard,
  className = '',
}) => {
  const cards = propCards || deck || [
    {
      id: '1',
      front: 'What is Quantum Superposition?',
      back: 'A principle of quantum mechanics where a system can exist in multiple states or configurations simultaneously until it is measured.',
      repetition: 2,
      interval: 3,
      easeFactor: 2.5,
      deckName: 'Quantum Fundamentals',
    },
  ];
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [completed, setCompleted] = useState(false);

  const currentCard = cards[currentIndex];

  const handleRating = (rating: number) => {
    if (!currentCard) return;
    onRateCard?.(currentCard.id, rating);

    setIsFlipped(false);
    if (currentIndex + 1 < cards.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCompleted(true);
    }
  };

  const handleReset = () => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setCompleted(false);
  };

  if (!currentCard || completed) {
    return (
      <div className={`glass-panel rounded-xl border border-emerald-500/20 p-6 bg-gray-900/70 text-center ${className}`}>
        <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
        <h4 className="text-sm font-semibold text-gray-200">Deck Review Completed!</h4>
        <p className="text-xs text-gray-400 mt-1 mb-4">
          All {cards.length} flashcards in this session have been reviewed according to SM-2 spaced repetition.
        </p>
        <Button variant="glass" onClick={handleReset}>
          Review Again
        </Button>
      </div>
    );
  }

  return (
    <div className={`glass-panel rounded-xl border border-violet-500/20 p-4 bg-gray-900/70 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-violet-400" />
          <span className="text-sm font-semibold text-gray-200">
            {currentCard.deckName || 'Ebbinghaus Spaced Repetition'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge color="purple">
            {currentIndex + 1} / {cards.length}
          </Badge>
        </div>
      </div>

      {/* Flip Flashcard */}
      <div
        onClick={() => setIsFlipped((v) => !v)}
        className="min-h-[160px] p-5 rounded-xl border border-white/10 bg-black/40 hover:border-violet-500/40 cursor-pointer transition-all flex flex-col justify-between relative group select-none shadow-inner"
      >
        <div className="flex items-center justify-between text-[11px] text-gray-500 mb-2">
          <span>{isFlipped ? 'ANSWER (BACK)' : 'PROMPT (FRONT)'}</span>
          <span className="flex items-center gap-1 text-violet-400 group-hover:text-violet-300">
            <RotateCw className="w-3 h-3" />
            <span>Click to flip</span>
          </span>
        </div>

        <div className="my-auto text-center px-4">
          <p className="text-sm text-gray-100 font-medium leading-relaxed">
            {isFlipped ? currentCard.back : currentCard.front}
          </p>
        </div>

        <div className="flex items-center justify-between text-[10px] text-gray-500 pt-2 border-t border-white/5">
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3 text-gray-400" />
            Interval: {currentCard.interval ?? 1}d (EF: {currentCard.easeFactor ?? 2.5})
          </span>
          <span>Rep: #{currentCard.repetition ?? 0}</span>
        </div>
      </div>

      {/* SM-2 1-5 Rating Controls */}
      <div className="mt-4 pt-3 border-t border-white/5">
        <div className="text-[11px] text-gray-400 text-center mb-2">
          {isFlipped
            ? 'Rate your recall ease (1 = Blackout, 5 = Perfect):'
            : 'Flip the card to reveal answer and rate memory retention'}
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {[
            { rate: 1, label: '1 - Total blackout', color: 'hover:bg-rose-500/20 hover:border-rose-500/40 text-rose-300' },
            { rate: 2, label: '2 - Incorrect / hard', color: 'hover:bg-orange-500/20 hover:border-orange-500/40 text-orange-300' },
            { rate: 3, label: '3 - Recalled w/ effort', color: 'hover:bg-amber-500/20 hover:border-amber-500/40 text-amber-300' },
            { rate: 4, label: '4 - Good recall', color: 'hover:bg-cyan-500/20 hover:border-cyan-500/40 text-cyan-300' },
            { rate: 5, label: '5 - Perfect & instant', color: 'hover:bg-emerald-500/20 hover:border-emerald-500/40 text-emerald-300' },
          ].map((item) => (
            <button
              key={item.rate}
              type="button"
              disabled={!isFlipped}
              onClick={() => handleRating(item.rate)}
              className={`p-2 rounded-lg border border-white/5 bg-white/[0.02] flex flex-col items-center justify-center gap-1 transition-all disabled:opacity-30 disabled:cursor-not-allowed ${item.color}`}
              title={item.label}
            >
              <div className="flex items-center gap-0.5">
                <Star className="w-3 h-3 fill-current" />
                <span className="font-bold text-xs">{item.rate}</span>
              </div>
              <span className="text-[9px] truncate w-full text-center opacity-80">
                {item.rate === 1 ? 'Blackout' : item.rate === 2 ? 'Hard' : item.rate === 3 ? 'Hesitant' : item.rate === 4 ? 'Good' : 'Easy'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
