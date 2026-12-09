'use client';

import type { Ref } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RANK_LABEL, type Rank } from '@/lib/cards/card';
import { showdownCardLabel, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import PlayingCard, { CardBack } from '@/components/match/online/PlayingCard';

const CLOSED_STACK_DEPTH = 3;
const TIPLU_TILT = 'rotate-90';
const OFFER_RING =
  'ring-4 ring-amber-300 ring-offset-2 ring-offset-emerald-700 dark:ring-offset-emerald-900';
const CARD_DROP = { type: 'spring', stiffness: 420, damping: 28 } as const;

interface LeastCountPilesProps {
  openCard: ShowdownCardCode | null;
  openPileCount: number;
  closedCount: number;
  tipluCard: ShowdownCardCode | null;
  wildRank: Rank | null;
  offerOpen: boolean;
  offerClosed: boolean;
  busy: boolean;
  onPickOpen: () => void;
  onPickClosed: () => void;
  deckRef: Ref<HTMLDivElement>;
  compact?: boolean;
}

function PileLabel({ children }: { children: string }) {
  return (
    <span className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-emerald-50/80">
      {children}
    </span>
  );
}

function TipluSlot({
  tipluCard,
  wildRank,
  compact,
}: {
  tipluCard: ShowdownCardCode | null;
  wildRank: Rank | null;
  compact: boolean;
}) {
  const label = wildRank ? `Wild · ${RANK_LABEL[wildRank]}` : 'Tiplu hidden';
  return (
    <div className="flex flex-col items-center">
      <div className={`${TIPLU_TILT} ${compact ? 'my-1' : 'my-2'}`}>
        {tipluCard ? (
          <PlayingCard code={tipluCard} size={compact ? 'xs' : 'sm'} />
        ) : (
          <CardBack size={compact ? 'xs' : 'sm'} />
        )}
      </div>
      <PileLabel>{label}</PileLabel>
    </div>
  );
}

export default function LeastCountPiles({
  openCard,
  openPileCount,
  closedCount,
  tipluCard,
  wildRank,
  offerOpen,
  offerClosed,
  busy,
  onPickOpen,
  onPickClosed,
  deckRef,
  compact = false,
}: LeastCountPilesProps) {
  const stackDepth = Math.min(CLOSED_STACK_DEPTH, Math.max(1, closedCount));
  const feltPadding = compact ? 'px-3 py-2 sm:px-4' : 'px-3 py-4 sm:px-6 sm:py-6';
  const pileHeight = compact ? 'h-14' : 'h-[4.5rem]';

  return (
    <div
      className={`grid grid-cols-3 items-end gap-2 rounded-[2rem] bg-gradient-to-b from-emerald-600 to-emerald-800 shadow-inner dark:from-emerald-800 dark:to-emerald-950 ${feltPadding}`}
    >
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onPickClosed}
          disabled={!offerClosed || busy}
          aria-label={`Closed deck, ${closedCount} cards${offerClosed ? '. Draw the top card' : ''}`}
          className={`relative rounded-lg transition ${offerClosed ? `${OFFER_RING} hover:-translate-y-1` : ''}`}
        >
          <div ref={deckRef} className="relative">
            {Array.from({ length: stackDepth }, (_, layer) => (
              <CardBack
                key={layer}
                size={compact ? 'sm' : 'md'}
                className={layer === 0 ? 'relative' : 'absolute left-0 top-0'}
                style={{ transform: `translate(${layer * 2}px, ${-layer * 2}px)` }}
              />
            ))}
          </div>
          <span className="absolute -bottom-2 -right-2 rounded-full bg-white px-1.5 text-[11px] font-bold text-gray-900 shadow">
            {closedCount}
          </span>
        </button>
        <PileLabel>Deck</PileLabel>
      </div>

      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onPickOpen}
          disabled={!offerOpen || busy}
          aria-label={
            openCard
              ? `Open card ${showdownCardLabel(openCard)}${offerOpen ? '. Take it' : ''}`
              : 'Open pile'
          }
          className={`relative flex ${pileHeight} items-end justify-center rounded-lg transition ${
            offerOpen ? `${OFFER_RING} hover:-translate-y-1` : ''
          }`}
        >
          <AnimatePresence initial={false}>
            {openCard && (
              <motion.div
                key={openCard}
                initial={{ y: 40, opacity: 0, rotate: -8 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={CARD_DROP}
              >
                <PlayingCard code={openCard} size={compact ? 'sm' : 'md'} />
              </motion.div>
            )}
          </AnimatePresence>
        </button>
        <PileLabel>{`Open · ${openPileCount}`}</PileLabel>
      </div>

      <TipluSlot tipluCard={tipluCard} wildRank={wildRank} compact={compact} />
    </div>
  );
}
