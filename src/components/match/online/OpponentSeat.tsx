'use client';

import { motion, useReducedMotion } from 'framer-motion';
import Avatar from '@/components/common/Avatar';
import { CardBack } from './PlayingCard';

const MAX_FANNED_BACKS = 5;
const FAN_STEP_DEGREES = 9;
const TURN_PULSE = {
  boxShadow: ['0 0 0 0 rgba(251,191,36,0.75)', '0 0 0 9px rgba(251,191,36,0)'],
};

interface OpponentSeatProps {
  name: string;
  profilePicUrl: string | null;
  cardCount: number;
  isTurn: boolean;
  isFirst: boolean;
  seatRef: (element: HTMLDivElement | null) => void;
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
}: OpponentSeatProps) {
  const reduceMotion = useReducedMotion();
  const shownBacks = Math.min(cardCount, MAX_FANNED_BACKS);

  return (
    <div ref={seatRef} className="flex w-[5.5rem] flex-col items-center gap-1 text-center">
      <motion.div
        className={`rounded-full ${isTurn ? 'ring-4 ring-amber-400 dark:ring-amber-300' : 'ring-2 ring-transparent'}`}
        animate={isTurn && !reduceMotion ? TURN_PULSE : undefined}
        transition={isTurn ? { duration: 1.2, repeat: Infinity } : undefined}
      >
        <Avatar name={name} profilePicUrl={profilePicUrl} size={40} />
      </motion.div>
      <p
        className={`w-full truncate text-xs font-semibold ${
          isTurn ? 'text-amber-700 dark:text-amber-300' : 'text-gray-800 dark:text-gray-200'
        }`}
      >
        {name}
      </p>
      <div className="relative flex h-9 items-end justify-center" aria-label={`${cardCount} cards`}>
        {Array.from({ length: shownBacks }, (_, index) => (
          <CardBack
            key={index}
            size="xs"
            className="-ml-3 origin-bottom first:ml-0"
            style={{ transform: `rotate(${fanAngle(index, shownBacks)}deg)` }}
          />
        ))}
        <span className="absolute -right-3 -top-1 rounded-full bg-gray-900 px-1.5 text-[10px] font-bold leading-4 text-white dark:bg-gray-100 dark:text-gray-900">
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
