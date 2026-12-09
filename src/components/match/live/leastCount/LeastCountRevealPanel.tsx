'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig, motion } from 'framer-motion';
import { X } from 'lucide-react';
import Avatar from '@/components/common/Avatar';
import PlayingCard from '@/components/match/online/PlayingCard';
import { RANK_LABEL, type Rank } from '@/lib/cards/card';
import { parseShowdownCard, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import type { LeastCountReveal, LeastCountScoreLine } from '@/lib/live/leastCount/table';
import type { PlayersById } from '@/types';

const VERDICT_SPRING = { type: 'spring', stiffness: 260, damping: 16 } as const;

const SCORING_LABEL: Record<LeastCountScoreLine['scoring'], string> = {
  declared: 'Declared',
  'laid-run': 'Laid sequence',
  'no-run': 'No sequence',
};

interface LeastCountRevealPanelProps {
  reveal: LeastCountReveal;
  round: number;
  playersById: PlayersById;
  viewerId: string | null;
  dealControl: ReactNode;
  onClose: () => void;
}

function nameOf(playersById: PlayersById, playerId: string): string {
  return playersById[playerId]?.name ?? 'Player';
}

function showerFirst(lines: LeastCountScoreLine[], showerId: string): LeastCountScoreLine[] {
  const shower = lines.filter((line) => line.playerId === showerId);
  return [...shower, ...lines.filter((line) => line.playerId !== showerId)];
}

interface CardGroupProps {
  cards: ShowdownCardCode[];
  wildRank: Rank;
  muted?: boolean;
}

function CardGroup({ cards, wildRank, muted = false }: CardGroupProps) {
  const frame = muted
    ? 'ring-1 ring-red-300 dark:ring-red-700'
    : 'ring-1 ring-gray-200 dark:ring-gray-600';
  return (
    <div className={`flex gap-1 rounded-lg p-1 ${frame}`}>
      {cards.map((card, index) => (
        <PlayingCard
          key={`${card}-${index}`}
          code={card}
          size="sm"
          highlighted={parseShowdownCard(card).rank === wildRank}
        />
      ))}
    </div>
  );
}

interface ScoreRowProps {
  line: LeastCountScoreLine;
  wildRank: Rank;
  playersById: PlayersById;
  viewerId: string | null;
  isShower: boolean;
}

function ScoreRow({ line, wildRank, playersById, viewerId, isShower }: ScoreRowProps) {
  const identity = playersById[line.playerId];
  return (
    <li className="min-w-0 border-b border-gray-100 py-3 last:border-b-0 dark:border-gray-700/60">
      <div className="mb-2 flex items-center gap-2">
        <Avatar
          name={identity?.name ?? 'Player'}
          profilePicUrl={identity?.profilePicUrl}
          size={28}
        />
        <span className="min-w-0 flex-1 truncate font-semibold text-gray-900 dark:text-white">
          {identity?.name ?? 'Player'}
          {line.playerId === viewerId && (
            <span className="ml-1 text-xs font-normal text-gray-500">(you)</span>
          )}
          <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
            {SCORING_LABEL[line.scoring]}
          </span>
        </span>
        <span
          className={`min-w-[3rem] rounded-lg px-2 py-0.5 text-center text-lg font-black tabular-nums ${
            isShower
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
              : 'bg-gray-100 text-gray-900 dark:bg-gray-700 dark:text-white'
          }`}
        >
          {line.score}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {line.laidRun && <CardGroup cards={line.laidRun} wildRank={wildRank} />}
        {line.groups.map((group) => (
          <CardGroup key={group.join(',')} cards={group} wildRank={wildRank} />
        ))}
        {line.loose.length > 0 && <CardGroup cards={line.loose} wildRank={wildRank} muted />}
        {line.hand.length === 0 && !line.laidRun && (
          <span className="text-sm text-gray-500 dark:text-gray-400">No cards left</span>
        )}
      </div>
    </li>
  );
}

export default function LeastCountRevealPanel({
  reveal,
  round,
  playersById,
  viewerId,
  dealControl,
  onClose,
}: LeastCountRevealPanelProps) {
  const [isMounted, setIsMounted] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const shower = nameOf(playersById, reveal.showerId);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  if (!isMounted) return null;

  return createPortal(
    <MotionConfig reducedMotion="user">
      <motion.div
        role="presentation"
        onClick={onClose}
        className="fixed inset-0 z-[70] flex items-end justify-center bg-gray-950/60 sm:items-center sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="least-count-reveal-title"
          onClick={(event) => event.stopPropagation()}
          className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl dark:bg-gray-800 sm:max-h-[90dvh] sm:w-[min(92vw,48rem)] sm:max-w-3xl sm:rounded-2xl"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
        >
          <div className="flex shrink-0 items-center justify-between px-4 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Round {round} · Show
            </p>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close round result"
              className="rounded p-1 text-gray-500 hover:text-gray-900 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <motion.div
            className="mx-4 mt-2 shrink-0 rounded-xl bg-emerald-600 px-4 py-3 text-center text-white"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={VERDICT_SPRING}
          >
            <h3 id="least-count-reveal-title" className="text-2xl font-black tracking-tight">
              {shower} called Show
            </h3>
            <p className="text-sm opacity-90">
              Tiplu {RANK_LABEL[reveal.wildRank]}: every {RANK_LABEL[reveal.wildRank]} was wild.
            </p>
          </motion.div>

          <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2">
            {showerFirst(reveal.lines, reveal.showerId).map((line) => (
              <ScoreRow
                key={line.playerId}
                line={line}
                wildRank={reveal.wildRank}
                playersById={playersById}
                viewerId={viewerId}
                isShower={line.playerId === reveal.showerId}
              />
            ))}
          </ul>

          <div className="shrink-0 border-t border-gray-100 p-4 dark:border-gray-700/60">
            {dealControl}
          </div>
        </motion.div>
      </motion.div>
    </MotionConfig>,
    document.body
  );
}
