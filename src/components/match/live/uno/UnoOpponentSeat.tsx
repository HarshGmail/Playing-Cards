'use client';

import Avatar from '@/components/common/Avatar';
import UnoCardBack from './UnoCardBack';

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
  eliminated?: boolean;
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
  eliminated = false,
}: UnoOpponentSeatProps) {
  const shownBacks = Math.min(cardCount, compact ? MAX_FANNED_BACKS_COMPACT : MAX_FANNED_BACKS);
  return (
    <div className={`flex w-24 flex-col items-center gap-0.5 text-center lg:w-36 ${eliminated ? 'opacity-60' : ''}`}>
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
        aria-label={eliminated ? 'Eliminated' : `${cardCount} cards`}
      >
        {eliminated ? (
          <span className="mb-2 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Eliminated
          </span>
        ) : (
          <>
            {Array.from({ length: shownBacks }, (_, index) => (
              <UnoCardBack
                key={index}
                size="xs"
                className="-ml-3 origin-bottom first:ml-0"
                style={{ transform: `rotate(${fanAngle(index, shownBacks)}deg)` }}
              />
            ))}
            <span className="absolute -right-3 -top-1 rounded-full bg-gray-900 px-1.5 text-[10px] font-bold leading-4 text-white dark:bg-gray-100 dark:text-gray-900">
              {cardCount}
            </span>
          </>
        )}
      </div>
      {saidUno && <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400">UNO</span>}
    </div>
  );
}
