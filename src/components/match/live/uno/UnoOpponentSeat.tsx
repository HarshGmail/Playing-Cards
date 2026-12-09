'use client';

import Avatar from '@/components/common/Avatar';
import type { UnoSide } from '@/lib/live/uno/core/faces';
import UnoCardBack from './UnoCardBack';
import UnoCardFace from './UnoCardFace';
import { frameForSide } from './unoCardFrame';

const AVATAR_SIZE = 40;
const MAX_FANNED_BACKS = 5;
const MAX_FANNED_BACKS_COMPACT = 4;
const FAN_STEP_DEGREES = 9;

interface UnoOpponentSeatProps {
  name: string;
  profilePicUrl: string | null;
  cardCount: number;
  isTurn: boolean;
  saidUno: boolean;
  compact?: boolean;
  visibleFaces?: string[] | null;
  visibleSide?: UnoSide;
}

function fanAngle(index: number, shown: number): number {
  return (index - (shown - 1) / 2) * FAN_STEP_DEGREES;
}

export default function UnoOpponentSeat({
  name,
  profilePicUrl,
  cardCount,
  isTurn,
  saidUno,
  compact = false,
  visibleFaces = null,
  visibleSide,
}: UnoOpponentSeatProps) {
  const maxFanned = compact ? MAX_FANNED_BACKS_COMPACT : MAX_FANNED_BACKS;
  const shownCount = Math.min(cardCount, maxFanned);
  const faces = visibleFaces ? visibleFaces.slice(0, maxFanned) : null;
  const fanned = faces ?? Array.from({ length: shownCount }, () => null);
  return (
    <div className="flex w-24 flex-col items-center gap-0.5 text-center lg:w-36">
      <div
        className={`rounded-full ${isTurn ? 'ring-4 ring-amber-400 dark:ring-amber-300' : 'ring-2 ring-transparent'}`}
      >
        <Avatar name={name} profilePicUrl={profilePicUrl} size={AVATAR_SIZE} />
      </div>
      <p
        className={`w-full truncate text-xs font-semibold ${
          isTurn ? 'text-amber-700 dark:text-amber-300' : 'text-gray-800 dark:text-gray-200'
        }`}
      >
        {name}
      </p>
      <div
        className="relative flex h-14 items-end justify-center"
        aria-label={`${cardCount} cards`}
      >
        {fanned.map((face, index) => {
          const style = { transform: `rotate(${fanAngle(index, fanned.length)}deg)` };
          const fanClass = '-ml-3 origin-bottom first:ml-0';
          if (face === null) {
            return <UnoCardBack key={index} size="xs" className={fanClass} style={style} />;
          }
          return (
            <UnoCardFace
              key={`${face}-${index}`}
              code={face}
              size="xs"
              frame={visibleSide === undefined ? 'black' : frameForSide(visibleSide)}
              side={visibleSide}
              className={fanClass}
              style={style}
            />
          );
        })}
        <span className="absolute -right-3 -top-1 rounded-full bg-gray-900 px-1.5 text-[10px] font-bold leading-4 text-white dark:bg-gray-100 dark:text-gray-900">
          {cardCount}
        </span>
      </div>
      {saidUno && <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400">UNO</span>}
    </div>
  );
}
