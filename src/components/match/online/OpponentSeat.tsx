'use client';

import { motion } from 'framer-motion';
import Avatar from '@/components/common/Avatar';
import { CardBack } from './PlayingCard';

const AVATAR_SIZE = 40;
const AVATAR_SIZE_LG = 56;
const AVATAR_SIZE_COMPACT = 40;
const MAX_FANNED_BACKS = 5;
const MAX_FANNED_BACKS_COMPACT = 4;
const FAN_STEP_DEGREES = 9;
const AT_REST = { scale: 1 };
const TURN_ARRIVAL = { scale: [0.9, 1] };
const TURN_ARRIVAL_TRANSITION = { duration: 0.3, ease: 'easeOut' } as const;

interface OpponentSeatProps {
  name: string;
  profilePicUrl: string | null;
  cardCount: number;
  isTurn: boolean;
  isFirst: boolean;
  seatRef: (element: HTMLDivElement | null) => void;
  compact?: boolean;
}

function fanAngle(index: number, shown: number): number {
  return (index - (shown - 1) / 2) * FAN_STEP_DEGREES;
}

export default function OpponentSeat({
  name,
  profilePicUrl,
  cardCount,
  isTurn,
  isFirst,
  seatRef,
  compact = false,
}: OpponentSeatProps) {
  const shownBacks = Math.min(cardCount, compact ? MAX_FANNED_BACKS_COMPACT : MAX_FANNED_BACKS);

  return (
    <div
      ref={seatRef}
      className={
        compact
          ? 'flex w-28 flex-col items-center gap-0.5 text-center'
          : 'flex w-[5.5rem] flex-col items-center gap-1 text-center lg:w-40'
      }
    >
      <motion.div
        className={`rounded-full ${isTurn ? 'ring-4 ring-amber-400 dark:ring-amber-300' : 'ring-2 ring-transparent'}`}
        animate={isTurn ? TURN_ARRIVAL : AT_REST}
        transition={TURN_ARRIVAL_TRANSITION}
      >
        {compact ? (
          <Avatar name={name} profilePicUrl={profilePicUrl} size={AVATAR_SIZE_COMPACT} />
        ) : (
          <>
            <div className="lg:hidden">
              <Avatar name={name} profilePicUrl={profilePicUrl} size={AVATAR_SIZE} />
            </div>
            <div className="hidden lg:block">
              <Avatar name={name} profilePicUrl={profilePicUrl} size={AVATAR_SIZE_LG} />
            </div>
          </>
        )}
      </motion.div>
      <p
        className={`w-full truncate font-semibold ${compact ? 'text-xs' : 'text-xs lg:text-sm'} ${
          isTurn ? 'text-amber-700 dark:text-amber-300' : 'text-gray-800 dark:text-gray-200'
        }`}
      >
        {name}
      </p>
      <div
        className={`relative flex items-end justify-center ${compact ? 'h-14' : 'h-9 lg:h-[3.25rem]'}`}
        aria-label={`${cardCount} cards`}
      >
        {Array.from({ length: shownBacks }, (_, index) => (
          <CardBack
            key={index}
            size={compact ? 'sm' : 'xs'}
            className={
              compact
                ? '-ml-5 origin-bottom first:ml-0'
                : '-ml-3 origin-bottom first:ml-0 lg:-ml-5 lg:h-[2.9rem] lg:w-[1.95rem]'
            }
            style={{ transform: `rotate(${fanAngle(index, shownBacks)}deg)` }}
          />
        ))}
        <span className="absolute -right-3 -top-1 rounded-full bg-gray-900 px-1.5 text-[10px] font-bold leading-4 text-white lg:-right-4 lg:-top-1.5 lg:px-2 lg:text-xs lg:leading-5 dark:bg-gray-100 dark:text-gray-900">
          {cardCount}
        </span>
      </div>
      {isFirst && (
        <span className="rounded-full bg-blue-100 px-1.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
          Started
        </span>
      )}
    </div>
  );
}
