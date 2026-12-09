'use client';

import type { CSSProperties } from 'react';
import { SUIT_SYMBOL } from '@/lib/cards/card';
import {
  isJoker,
  isRedCard,
  parseShowdownCard,
  showdownCardLabel,
  showdownRankLabel,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';

export type CardSize = 'xs' | 'sm' | 'md' | 'hand' | 'inline';

const COMPACT_SIZES: readonly CardSize[] = ['xs', 'inline'];

const SIZE_CLASSES: Record<CardSize, string> = {
  xs: 'h-8 w-[1.35rem] rounded-[3px]',
  sm: 'h-14 w-10 rounded-md',
  md: 'h-[4.5rem] w-[3.25rem] rounded-lg',
  hand: 'h-[4.75rem] w-[3.4rem] rounded-lg sm:h-24 sm:w-[4.25rem]',
  inline: 'mx-[0.15em] inline-block h-[1.6em] w-[1.1em] rounded-[3px] align-baseline',
};

const CORNER_TEXT: Record<CardSize, string> = {
  xs: 'text-[8px]',
  sm: 'text-[11px]',
  md: 'text-xs',
  hand: 'text-xs sm:text-sm',
  inline: 'text-[0.5em]',
};

const CENTER_TEXT: Record<CardSize, string> = {
  xs: 'text-[10px]',
  sm: 'text-lg',
  md: 'text-2xl',
  hand: 'text-2xl sm:text-3xl',
  inline: 'text-[0.9em]',
};

const CARD_BACK_PATTERN = {
  backgroundImage:
    'repeating-linear-gradient(45deg, rgba(255,255,255,0.14) 0 2px, transparent 2px 7px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.14) 0 2px, transparent 2px 7px)',
};

interface CardBackProps {
  size?: CardSize;
  className?: string;
  style?: CSSProperties;
}

export function CardBack({ size = 'md', className = '', style }: CardBackProps) {
  return (
    <div
      aria-hidden
      style={style}
      className={`${SIZE_CLASSES[size]} border border-white/70 bg-gradient-to-br from-indigo-500 to-blue-800 shadow-md dark:border-white/30 ${className}`}
    >
      <div className="h-full w-full rounded-[inherit] p-[3px]">
        <div
          className="h-full w-full rounded-[inherit] border border-white/40"
          style={CARD_BACK_PATTERN}
        />
      </div>
    </div>
  );
}

interface PlayingCardProps {
  code: ShowdownCardCode;
  size?: CardSize;
  jokerRank?: ShowdownRank | null;
  selected?: boolean;
  highlighted?: boolean;
  className?: string;
  as?: 'div' | 'span';
}

function isCompact(size: CardSize): boolean {
  return COMPACT_SIZES.includes(size);
}

function PrintedJokerFace({ size }: { size: CardSize }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center text-fuchsia-600 dark:text-fuchsia-500">
      <span className={`${CENTER_TEXT[size]} leading-none`}>★</span>
      {!isCompact(size) && (
        <span className="mt-0.5 text-[8px] font-black tracking-widest">JOKER</span>
      )}
    </div>
  );
}

export default function PlayingCard({
  code,
  size = 'md',
  jokerRank = null,
  selected = false,
  highlighted = false,
  className = '',
  as: Root = 'div',
}: PlayingCardProps) {
  const card = parseShowdownCard(code);
  const colour = isRedCard(code) ? 'text-red-600' : 'text-gray-900';
  const showJokerBadge = card.suit !== null && isJoker(code, jokerRank) && !isCompact(size);
  const ring = selected
    ? 'ring-4 ring-amber-400 dark:ring-amber-300'
    : highlighted
      ? 'ring-4 ring-sky-400 dark:ring-sky-300'
      : '';

  return (
    <Root
      role="img"
      aria-label={showdownCardLabel(code)}
      className={`${SIZE_CLASSES[size]} relative select-none border border-gray-300 bg-white shadow-md ${ring} ${className}`}
    >
      {card.suit === null ? (
        <PrintedJokerFace size={size} />
      ) : (
        <>
          <span
            className={`absolute left-1 top-0.5 font-bold leading-none ${CORNER_TEXT[size]} ${colour}`}
          >
            {showdownRankLabel(card.rank)}
            <br />
            {SUIT_SYMBOL[card.suit]}
          </span>
          <span
            className={`absolute inset-0 flex items-center justify-center ${CENTER_TEXT[size]} ${colour}`}
          >
            {SUIT_SYMBOL[card.suit]}
          </span>
        </>
      )}
      {showJokerBadge && (
        <span className="absolute -right-1 -top-1 rounded-full bg-amber-400 px-1 text-[9px] font-black leading-4 text-amber-950 shadow">
          ★0
        </span>
      )}
    </Root>
  );
}
