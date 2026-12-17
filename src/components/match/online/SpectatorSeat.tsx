'use client';

import { motion } from 'framer-motion';
import Avatar from '@/components/common/Avatar';
import {
  sortShowdownHand,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import {
  runningTotalOf,
  type MoveRatingLabel,
  type MoveRatingTone,
} from '@/lib/domain/spectatorCommentary';
import PlayingCard from './PlayingCard';

const SEAT_AVATAR_SIZE = 32;
const RATING_FADE_SECONDS = 0.6;
const TURN_CHIP_CLASSES =
  'rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-amber-950';
const RATING_TONE_CLASSES: Record<MoveRatingTone, string> = {
  best: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  weaker: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
};

export interface SeatRating {
  label: MoveRatingLabel;
  faded: boolean;
}

interface SpectatorSeatProps {
  name: string;
  profilePicUrl: string | null;
  hand: ShowdownCardCode[];
  jokerRank: ShowdownRank;
  isTurn: boolean;
  rating: SeatRating | null;
  seatRef: (element: HTMLDivElement | null) => void;
}

function cardCountLabel(count: number): string {
  return `${count} card${count === 1 ? '' : 's'}`;
}

export default function SpectatorSeat({
  name,
  profilePicUrl,
  hand,
  jokerRank,
  isTurn,
  rating,
  seatRef,
}: SpectatorSeatProps) {
  const sortedHand = sortShowdownHand(hand);
  const total = runningTotalOf(hand, jokerRank);

  return (
    <div
      ref={seatRef}
      className={`flex w-[46%] min-w-0 flex-col items-center gap-1.5 rounded-2xl bg-emerald-900/30 p-2 text-center sm:w-[30%] lg:w-[22%] ${
        isTurn ? 'ring-4 ring-amber-400 dark:ring-amber-300' : 'ring-2 ring-transparent'
      }`}
    >
      <div className="flex w-full min-w-0 items-center justify-center gap-2">
        <Avatar name={name} profilePicUrl={profilePicUrl} size={SEAT_AVATAR_SIZE} />
        <div className="min-w-0 text-left">
          <p className="truncate text-sm font-semibold text-white">{name}</p>
          <p className="text-[11px] text-emerald-50/90">{`Total ${total} · ${cardCountLabel(hand.length)}`}</p>
        </div>
      </div>

      <div className="flex justify-center lg:hidden">
        {sortedHand.map((code, index) => (
          <PlayingCard
            key={code}
            code={code}
            size="xs"
            jokerRank={jokerRank}
            className={index === 0 ? '' : '-ml-2'}
          />
        ))}
      </div>
      <div className="hidden justify-center lg:flex">
        {sortedHand.map((code, index) => (
          <PlayingCard
            key={code}
            code={code}
            size="sm"
            jokerRank={jokerRank}
            className={index === 0 ? '' : '-ml-4'}
          />
        ))}
      </div>

      <span className={`${TURN_CHIP_CLASSES} ${isTurn ? '' : 'invisible'}`} aria-hidden={!isTurn}>
        Turn
      </span>

      <div className="flex h-6 items-center justify-center">
        {rating && (
          <motion.span
            initial={false}
            animate={{ opacity: rating.faded ? 0 : 1 }}
            transition={{ duration: RATING_FADE_SECONDS }}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${RATING_TONE_CLASSES[rating.label.tone]}`}
          >
            {rating.label.text}
          </motion.span>
        )}
      </div>
    </div>
  );
}
