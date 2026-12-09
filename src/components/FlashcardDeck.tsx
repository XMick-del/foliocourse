import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCw,
} from 'lucide-react';
import type { Flashcard, FlashcardRating } from '../types/course';

interface FlashcardDeckProps {
  cards: Flashcard[];
  ratings: Record<string, FlashcardRating>;
  onRate: (cardId: string, rating: FlashcardRating) => void;
}

export const FlashcardDeck: React.FC<FlashcardDeckProps> = ({
  cards,
  ratings,
  onRate,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'review'>('all');
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const visibleCards = useMemo(() => {
    if (filterMode === 'review') {
      const needReview = cards.filter((c) => ratings[c.id] !== 'mastered');
      return needReview.length > 0 ? needReview : cards;
    }
    return cards;
  }, [cards, filterMode, ratings]);

  useEffect(() => {
    setIndex(0);
    setFlipped(false);
  }, [cards, filterMode]);

  if (cards.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No flashcards were generated for this lesson.
      </div>
    );
  }

  const activeCard = visibleCards[Math.min(index, visibleCards.length - 1)];
  const currentRating = ratings[activeCard.id];
  const masteredCount = cards.filter((c) => ratings[c.id] === 'mastered').length;

  const goPrev = () => {
    setFlipped(false);
    setIndex((i) => (i - 1 + visibleCards.length) % visibleCards.length);
  };

  const goNext = () => {
    setFlipped(false);
    setIndex((i) => (i + 1) % visibleCards.length);
  };

  const handleRate = (rating: FlashcardRating) => {
    onRate(activeCard.id, rating);
    if (visibleCards.length > 1) {
      setFlipped(false);
      setIndex((i) => (i + 1) % visibleCards.length);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm text-slate-600 tabular-nums">
          <span className="font-semibold text-slate-900">
            {masteredCount} of {cards.length}
          </span>{' '}
          mastered
        </div>

        <div
          role="group"
          aria-label="Filter flashcards"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Cards ({cards.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('review')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterMode === 'review'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Needs Review ({cards.length - masteredCount})
          </button>
        </div>
      </div>

      {/* 3D Flip Card */}
      <div className="perspective-1000">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={
            flipped
              ? 'Flashcard answer showing. Click to flip back to question.'
              : 'Flashcard question showing. Click to flip to answer.'
          }
          className="relative block h-64 w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 rounded-xl"
        >
          <div
            className={`preserve-3d relative h-full w-full transition-transform duration-300 ${
              flipped ? 'rotate-y-180' : ''
            }`}
          >
            {/* Front */}
            <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-7">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  Card {index + 1} / {visibleCards.length}
                  {activeCard.sourcePage ? ` · ${activeCard.sourcePage}` : ''}
                </span>
                {currentRating === 'mastered' && (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mastered</span>
                  </span>
                )}
              </div>

              <div className="my-auto text-center">
                <div className="font-display text-lg font-semibold text-slate-900 sm:text-xl">
                  {activeCard.front}
                </div>
                {activeCard.hint && (
                  <p className="mt-3 text-xs text-slate-500">
                    Hint: {activeCard.hint}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-blue-700">
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Click card to reveal answer</span>
              </div>
            </div>

            {/* Back */}
            <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-xl border border-blue-200 bg-blue-50/40 p-7">
              <div className="flex items-center justify-between text-xs text-blue-700 font-medium">
                <span>Answer</span>
                {activeCard.sourcePage && (
                  <span className="font-mono text-slate-500">
                    {activeCard.sourcePage}
                  </span>
                )}
              </div>

              <div className="my-auto text-center text-base leading-relaxed font-medium text-slate-900">
                {activeCard.back}
              </div>

              <div className="text-center text-xs text-slate-500">
                Rate your confidence below
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Rating & Navigation Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous flashcard"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next flashcard"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleRate('review')}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentRating === 'review'
                ? 'border-amber-400 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Needs Review
          </button>
          <button
            type="button"
            onClick={() => handleRate('good')}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentRating === 'good'
                ? 'border-blue-400 bg-blue-50 text-blue-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Good
          </button>
          <button
            type="button"
            onClick={() => handleRate('mastered')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentRating === 'mastered'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            Mastered
          </button>
        </div>
      </div>
    </div>
  );
};
