'use client';

import type { Ref } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownToLine, ArrowUpDown, Check, Layers, Megaphone, Undo2 } from 'lucide-react';
import {
  showdownCardLabel,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import type { Discard, DiscardKind } from '@/lib/domain/onlineShowdown';
import HandFan from './HandFan';
import PlayingCard from './PlayingCard';

const DISCARD_KIND_LABEL: Record<DiscardKind, string> = {
  single: 'One card',
  'identical-pair': 'Identical pair',
  'three-of-a-kind': 'Three of a kind',
  sequence: 'Sequence',
};

const SET_HINT =
  'Tap a card. Sets: three Js, Qs or Ks, three in a row of one suit, or an identical pair.';
const MATCHED_SELECTION_HINT_SUFFIX = 'matches the open card: end your turn, or still pick a card.';
const MATCHED_STAGED_HINT = 'You matched the open card: end your turn, or still pick a card.';
const NO_PICK_HINT_SUFFIX = 'matches the open card: your turn ends with no pick.';

interface MyHandAreaProps {
  hand: ShowdownCardCode[];
  handTotal: number;
  selected: ShowdownCardCode[];
  highlighted: ShowdownCardCode[];
  staged: ShowdownCardCode[] | null;
  discard: Discard | null;
  matchesOpenCard: boolean;
  stagedMatchesOpenCard: boolean;
  canPickSomething: boolean;
  jokerRank: ShowdownRank;
  openCard: ShowdownCardCode | null;
  myTurn: boolean;
  canShow: boolean;
  canPickOpen: boolean;
  canDrawClosed: boolean;
  busy: boolean;
  onToggle: (card: ShowdownCardCode) => void;
  onReorder: (cards: ShowdownCardCode[]) => void;
  onSort: () => void;
  onPutDown: () => void;
  onEndTurn: () => void;
  onPickOpen: () => void;
  onPickClosed: () => void;
  onUndo: () => void;
  onShow: () => void;
  handRef: Ref<HTMLDivElement>;
}

function selectionHint(
  selected: ShowdownCardCode[],
  discard: Discard | null,
  matchesOpenCard: boolean,
  canPickSomething: boolean
): string {
  if (selected.length === 0) return SET_HINT;
  if (!discard) return 'Those cards cannot go down together.';
  const kindLabel = DISCARD_KIND_LABEL[discard.kind];
  if (matchesOpenCard && !canPickSomething) return `${kindLabel} ${NO_PICK_HINT_SUFFIX}`;
  if (matchesOpenCard) return `${kindLabel} ${MATCHED_SELECTION_HINT_SUFFIX}`;
  return `${DISCARD_KIND_LABEL[discard.kind]}. Put it down, then pick.`;
}

const PRIMARY_BUTTON =
  'inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow transition disabled:cursor-not-allowed disabled:opacity-40';

export default function MyHandArea({
  hand,
  handTotal,
  selected,
  highlighted,
  staged,
  discard,
  matchesOpenCard,
  stagedMatchesOpenCard,
  canPickSomething,
  jokerRank,
  openCard,
  myTurn,
  canShow,
  canPickOpen,
  canDrawClosed,
  busy,
  onToggle,
  onReorder,
  onSort,
  onPutDown,
  onEndTurn,
  onPickOpen,
  onPickClosed,
  onUndo,
  onShow,
  handRef,
}: MyHandAreaProps) {
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between px-1 text-xs text-gray-600 dark:text-gray-400">
        <span className="font-semibold uppercase tracking-wide">Your hand</span>
        <div className="flex items-center gap-3">
          <span>
            Total{' '}
            <span className="font-bold tabular-nums text-gray-900 dark:text-white">
              {handTotal}
            </span>
          </span>
          <button
            type="button"
            onClick={onSort}
            disabled={busy || hand.length < 2}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-gray-600 hover:text-gray-900 disabled:opacity-40 dark:text-gray-300 dark:hover:text-white"
          >
            <ArrowUpDown className="h-3.5 w-3.5" aria-hidden />
            Sort
          </button>
        </div>
      </div>

      <AnimatePresence>
        {staged && (
          <motion.div
            className="mt-2 flex items-center justify-center gap-3 rounded-xl border border-dashed border-amber-400 bg-amber-50 p-2 dark:border-amber-500/60 dark:bg-amber-900/20"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Putting down
            </span>
            <div className="flex -space-x-4">
              {staged.map((card) => (
                <PlayingCard key={card} code={card} size="sm" jokerRank={jokerRank} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <HandFan
        cards={hand}
        selected={selected}
        highlighted={highlighted}
        jokerRank={jokerRank}
        interactive={!staged && !busy}
        onToggle={onToggle}
        onReorder={onReorder}
        handRef={handRef}
      />

      {staged ? (
        <div className="mt-2 space-y-2">
          <p className="text-center text-sm font-medium text-gray-700 dark:text-gray-300">
            {stagedMatchesOpenCard ? MATCHED_STAGED_HINT : 'Now pick one card'}
          </p>
          {stagedMatchesOpenCard && (
            <button
              type="button"
              onClick={onEndTurn}
              disabled={busy}
              className={`${PRIMARY_BUTTON} w-full bg-gray-900 text-white hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100`}
            >
              <Check className="h-4 w-4" aria-hidden />
              End turn
            </button>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onPickOpen}
              disabled={!canPickOpen || busy}
              className={`${PRIMARY_BUTTON} bg-emerald-600 text-white hover:bg-emerald-700`}
            >
              <ArrowDownToLine className="h-4 w-4" aria-hidden />
              {openCard && canPickOpen ? `Take ${showdownCardLabel(openCard)}` : 'Open card locked'}
            </button>
            <button
              type="button"
              onClick={onPickClosed}
              disabled={!canDrawClosed || busy}
              className={`${PRIMARY_BUTTON} bg-blue-600 text-white hover:bg-blue-700`}
            >
              <Layers className="h-4 w-4" aria-hidden />
              Draw from deck
            </button>
          </div>
          <button
            type="button"
            onClick={onUndo}
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 py-1 text-xs font-semibold text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden />
            Take the cards back
          </button>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <p className="min-h-[2.5rem] text-center text-xs text-gray-600 dark:text-gray-400">
            {myTurn
              ? selectionHint(selected, discard, matchesOpenCard, canPickSomething)
              : 'Plan your next move while you wait.'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onShow}
              disabled={!canShow || busy}
              className={`${PRIMARY_BUTTON} bg-amber-500 text-amber-950 hover:bg-amber-400`}
            >
              <Megaphone className="h-4 w-4" aria-hidden />
              Show
            </button>
            <button
              type="button"
              onClick={onPutDown}
              disabled={!myTurn || !discard || busy}
              className={`${PRIMARY_BUTTON} bg-gray-900 text-white hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100`}
            >
              {matchesOpenCard ? 'Put down · match' : 'Put down'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
