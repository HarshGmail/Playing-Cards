'use client';

import type { Ref } from 'react';
import { ArrowDownToLine, ArrowUpDown, Layers, Megaphone, Trash2, Workflow } from 'lucide-react';
import HandFan from '@/components/match/online/HandFan';
import { showdownCardLabel, type ShowdownCardCode } from '@/lib/cards/showdownCards';

const PRIMARY_BUTTON =
  'inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold shadow transition disabled:cursor-not-allowed disabled:opacity-40';

interface LeastCountHandAreaProps {
  hand: ShowdownCardCode[];
  pointsInHand: number;
  selected: ShowdownCardCode[];
  wildCards: ShowdownCardCode[];
  hint: string;
  myTurn: boolean;
  isDrawStage: boolean;
  openCard: ShowdownCardCode | null;
  canPickOpen: boolean;
  canDrawClosed: boolean;
  canLayRun: boolean;
  canDiscard: boolean;
  canShow: boolean;
  laySelectionValid: boolean;
  busy: boolean;
  onToggle: (card: ShowdownCardCode) => void;
  onReorder: (cards: ShowdownCardCode[]) => void;
  onSort: () => void;
  onPickOpen: () => void;
  onPickClosed: () => void;
  onLayRun: () => void;
  onDiscard: () => void;
  onShow: () => void;
  handRef: Ref<HTMLDivElement>;
}

function DrawButtons(
  props: Pick<
    LeastCountHandAreaProps,
    'openCard' | 'canPickOpen' | 'canDrawClosed' | 'busy' | 'onPickOpen' | 'onPickClosed'
  >
) {
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={props.onPickOpen}
        disabled={!props.canPickOpen || props.busy}
        className={`${PRIMARY_BUTTON} bg-emerald-600 text-white hover:bg-emerald-700`}
      >
        <ArrowDownToLine className="h-4 w-4" aria-hidden />
        {props.openCard ? `Take ${showdownCardLabel(props.openCard)}` : 'Open pile empty'}
      </button>
      <button
        type="button"
        onClick={props.onPickClosed}
        disabled={!props.canDrawClosed || props.busy}
        className={`${PRIMARY_BUTTON} bg-blue-600 text-white hover:bg-blue-700`}
      >
        <Layers className="h-4 w-4" aria-hidden />
        Draw from deck
      </button>
    </div>
  );
}

function DiscardButtons(
  props: Pick<
    LeastCountHandAreaProps,
    'canLayRun' | 'canDiscard' | 'laySelectionValid' | 'busy' | 'onLayRun' | 'onDiscard'
  >
) {
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={props.onLayRun}
        disabled={!props.canLayRun || !props.laySelectionValid || props.busy}
        className={`${PRIMARY_BUTTON} bg-emerald-600 text-white hover:bg-emerald-700`}
      >
        <Workflow className="h-4 w-4" aria-hidden />
        Lay sequence
      </button>
      <button
        type="button"
        onClick={props.onDiscard}
        disabled={!props.canDiscard || props.busy}
        className={`${PRIMARY_BUTTON} bg-gray-900 text-white hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100`}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
        Discard
      </button>
    </div>
  );
}

export default function LeastCountHandArea({
  hand,
  pointsInHand,
  selected,
  wildCards,
  hint,
  myTurn,
  isDrawStage,
  busy,
  onToggle,
  onReorder,
  onSort,
  handRef,
  onShow,
  canShow,
  ...actions
}: LeastCountHandAreaProps) {
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between px-1 text-xs text-gray-600 dark:text-gray-400">
        <span className="font-semibold uppercase tracking-wide">Your hand</span>
        <div className="flex items-center gap-3">
          <span>
            Points{' '}
            <span className="font-bold tabular-nums text-gray-900 dark:text-white">
              {pointsInHand}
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

      <HandFan
        cards={hand}
        selected={selected}
        highlighted={wildCards}
        jokerRank={null}
        interactive={!busy}
        onToggle={onToggle}
        onReorder={onReorder}
        handRef={handRef}
      />

      <div className="mt-2 space-y-2">
        <p className="min-h-[2.5rem] text-center text-xs text-gray-600 dark:text-gray-400">
          {myTurn ? hint : 'Plan your next move while you wait.'}
        </p>
        {myTurn && isDrawStage && <DrawButtons {...actions} busy={busy} />}
        {myTurn && !isDrawStage && <DiscardButtons {...actions} busy={busy} />}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onShow}
            disabled={!canShow || busy}
            className={`${PRIMARY_BUTTON} flex-none bg-amber-500 px-5 text-amber-950 hover:bg-amber-400`}
          >
            <Megaphone className="h-4 w-4" aria-hidden />
            Show
          </button>
          <p className="text-right text-[11px] text-gray-500 dark:text-gray-400">
            {wildCards.length > 0 ? 'Blue ring: wild card' : `${selected.length} selected`}
          </p>
        </div>
      </div>
    </div>
  );
}
