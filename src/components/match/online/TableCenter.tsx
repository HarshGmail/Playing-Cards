'use client';

import type { Ref } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Ban } from 'lucide-react';
import {
  showdownCardLabel,
  showdownRankLabel,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import PlayingCard, { CardBack } from './PlayingCard';

const CLOSED_STACK_DEPTH = 3;
const SET_FAN_OFFSET_PX = 14;
const CARD_DROP = { type: 'spring', stiffness: 420, damping: 28 } as const;

interface TableCenterProps {
  jokerCard: ShowdownCardCode;
  jokerRank: ShowdownRank;
  topSet: ShowdownCardCode[];
  openPileCount: number;
  closedCount: number;
  canPickOpen: boolean;
  offerOpen: boolean;
  offerClosed: boolean;
  busy: boolean;
  onPickOpen: () => void;
  onPickClosed: () => void;
  deckRef: Ref<HTMLDivElement>;
  compact?: boolean;
}

const OFFER_RING =
  'ring-4 ring-amber-300 ring-offset-2 ring-offset-emerald-700 dark:ring-offset-emerald-900';

function PileLabel({ children }: { children: string }) {
  return (
    <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-50/80">
      {children}
    </span>
  );
}

export default function TableCenter({
  jokerCard,
  jokerRank,
  topSet,
  openPileCount,
  closedCount,
  canPickOpen,
  offerOpen,
  offerClosed,
  busy,
  onPickOpen,
  onPickClosed,
  deckRef,
  compact = false,
}: TableCenterProps) {
  const openCard = topSet[topSet.length - 1] ?? null;
  const stackDepth = Math.min(CLOSED_STACK_DEPTH, Math.max(1, closedCount));
  const deckSize = compact ? 'sm' : 'md';
  const pileSizeClass = compact ? 'h-14' : 'h-[4.5rem]';
  const pileBaseWidth = compact ? '2.5rem' : '3.25rem';
  const pileCardSize = compact ? 'sm' : 'md';
  const feltPadding = compact
    ? 'px-3 py-2 sm:px-4 sm:py-2'
    : 'px-3 py-4 sm:px-6 sm:py-6';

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
                size={deckSize}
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
          className={`relative flex ${pileSizeClass} items-end justify-center rounded-lg transition ${
            offerOpen ? `${OFFER_RING} hover:-translate-y-1` : ''
          }`}
          style={{ width: `calc(${pileBaseWidth} + ${(topSet.length - 1) * SET_FAN_OFFSET_PX}px)` }}
        >
          <AnimatePresence initial={false}>
            {topSet.map((card, index) => (
              <motion.div
                key={card}
                className="absolute bottom-0"
                style={{ left: index * SET_FAN_OFFSET_PX }}
                initial={{ y: 40, opacity: 0, rotate: -8 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={CARD_DROP}
              >
                <PlayingCard code={card} size={pileCardSize} jokerRank={jokerRank} />
              </motion.div>
            ))}
          </AnimatePresence>
          {openCard && !canPickOpen && (
            <span
              className="absolute -right-2 -top-2 rounded-full bg-red-600 p-0.5 text-white shadow"
              title="The 7♥ can never be picked up"
            >
              <Ban className="h-3.5 w-3.5" aria-hidden />
            </span>
          )}
        </button>
        <PileLabel>{`Open · ${openPileCount}`}</PileLabel>
      </div>

      <div className="flex flex-col items-center">
        <div className="rotate-6">
          <PlayingCard code={jokerCard} size="sm" jokerRank={jokerRank} />
        </div>
        <PileLabel>{`Joker · ${showdownRankLabel(jokerRank)}`}</PileLabel>
      </div>
    </div>
  );
}
