'use client';

import { RotateCcw, RotateCw } from 'lucide-react';
import type { UnoColour } from '@/lib/live/uno/core/cards';
import type { UnoDirection } from '@/lib/live/uno/core/types';
import UnoCardBack from './UnoCardBack';
import UnoCardFace, { type UnoFace } from './UnoCardFace';
import { COLOUR_NAME } from './unoCopy';

const COLOUR_DOT_CLASSES: Record<UnoColour, string> = {
  red: 'bg-red-600',
  yellow: 'bg-yellow-400',
  green: 'bg-green-600',
  blue: 'bg-blue-600',
};

const PILE_LABEL_CLASSES =
  'text-[10px] font-semibold uppercase tracking-wider text-emerald-50/80';

interface UnoPilesProps {
  openCard: string;
  openFace?: UnoFace;
  hiddenClaim?: string | null;
  activeColour: UnoColour | null;
  direction: UnoDirection;
  drawPileCount: number;
  canDraw: boolean;
  drawLabel: string;
  busy: boolean;
  onDraw: () => void;
}

export default function UnoPiles({
  openCard,
  openFace,
  hiddenClaim = null,
  activeColour,
  direction,
  drawPileCount,
  canDraw,
  drawLabel,
  busy,
  onDraw,
}: UnoPilesProps) {
  const DirectionIcon = direction === 1 ? RotateCw : RotateCcw;
  const directionLabel = direction === 1 ? 'Clockwise' : 'Counter-clockwise';
  return (
    <div className="grid grid-cols-3 items-center gap-2 rounded-[2rem] bg-gradient-to-b from-emerald-600 to-emerald-800 px-3 py-4 shadow-inner dark:from-emerald-800 dark:to-emerald-950 sm:px-6 sm:py-6">
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onDraw}
          disabled={!canDraw || busy}
          aria-label={`Draw pile, ${drawPileCount} cards${canDraw ? `. ${drawLabel}` : ''}`}
          className={`relative rounded-lg transition disabled:cursor-not-allowed ${
            canDraw ? 'ring-4 ring-amber-300 ring-offset-2 ring-offset-emerald-700 hover:-translate-y-1' : ''
          }`}
        >
          <UnoCardBack size="md" />
          <span className="absolute -bottom-2 -right-2 rounded-full bg-white px-1.5 text-[11px] font-bold text-gray-900 shadow">
            {drawPileCount}
          </span>
        </button>
        <span className={`mt-1 ${PILE_LABEL_CLASSES}`}>{canDraw ? drawLabel : 'Draw pile'}</span>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        {hiddenClaim === null ? (
          <UnoCardFace size="md" {...(openFace ?? { code: openCard })} />
        ) : (
          <div className="relative">
            <UnoCardBack size="md" />
            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-1.5 text-[10px] font-semibold text-gray-900 shadow">
              Claimed: {hiddenClaim}
            </span>
          </div>
        )}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-gray-900">
          <span
            className={`h-2.5 w-2.5 rounded-full ${activeColour ? COLOUR_DOT_CLASSES[activeColour] : 'bg-gray-400'}`}
            aria-hidden
          />
          {activeColour ? COLOUR_NAME[activeColour] : 'Choose a colour'}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1 text-emerald-50">
        <span
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15"
          role="img"
          aria-label={`Play runs ${directionLabel.toLowerCase()}`}
        >
          <DirectionIcon className="h-6 w-6" aria-hidden />
        </span>
        <span className={PILE_LABEL_CLASSES}>{directionLabel}</span>
      </div>
    </div>
  );
}
