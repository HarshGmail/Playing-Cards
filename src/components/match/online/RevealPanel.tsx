'use client';

import type { ReactNode } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { Shuffle, X } from 'lucide-react';
import Avatar from '@/components/common/Avatar';
import { sortShowdownHand, type ShowdownRank } from '@/lib/cards/showdownCards';
import { WRONG_SHOW_PENALTY } from '@/lib/domain/showdownStats';
import type { PlayersById, ShowdownReveal } from '@/types';
import LapTotalsChart from './LapTotalsChart';
import PlayingCard from './PlayingCard';

const ROW_STAGGER_SECONDS = 0.35;
const CARD_STAGGER_SECONDS = 0.07;
const VERDICT_SPRING = { type: 'spring', stiffness: 260, damping: 16 } as const;

interface RevealPanelProps {
  reveal: ShowdownReveal;
  seats: string[];
  jokerRank: ShowdownRank;
  round: number;
  playersById: PlayersById;
  viewerId: string | null;
  dealControl: ReactNode;
  onClose: () => void;
}

function nameOf(playersById: PlayersById, playerId: string): string {
  return playersById[playerId]?.name ?? 'Player';
}

function verdictCopy(reveal: ShowdownReveal, playersById: PlayersById) {
  const shower = nameOf(playersById, reveal.showerId);
  const showerTotal = reveal.totals[reveal.showerId];
  if (reveal.correct) {
    return {
      title: 'Correct show!',
      detail: `${shower} was lowest with ${showerTotal} and scores 0.`,
    };
  }
  const beaters = Object.entries(reveal.totals)
    .filter(([playerId, total]) => playerId !== reveal.showerId && total <= showerTotal)
    .map(([playerId]) => nameOf(playersById, playerId));
  return {
    title: `Wrong show +${WRONG_SHOW_PENALTY}`,
    detail: `${shower} showed ${showerTotal}, but ${beaters.join(', ')} matched or beat it.`,
  };
}

function scoreBadgeClasses(isShower: boolean, penalised: boolean): string {
  if (penalised) return 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
  if (isShower)
    return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
  return 'bg-gray-100 text-gray-900 dark:bg-gray-700 dark:text-white';
}

function showerFirst(seats: string[], showerId: string): string[] {
  return [showerId, ...seats.filter((seat) => seat !== showerId)];
}

export default function RevealPanel({
  reveal,
  seats,
  jokerRank,
  round,
  playersById,
  viewerId,
  dealControl,
  onClose,
}: RevealPanelProps) {
  const verdict = verdictCopy(reveal, playersById);
  const verdictClasses = reveal.correct ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white';

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className="absolute inset-0 z-40 flex items-end justify-center bg-gray-950/60 p-2 sm:items-center sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reveal-title"
          className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl dark:bg-gray-800"
          initial={{ y: 40 }}
          animate={{ y: 0 }}
        >
          <div className="flex items-center justify-between px-4 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Round {round} · Showdown
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close round result"
              className="rounded p-1 text-gray-500 hover:text-gray-900 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <motion.div
            className={`mx-4 mt-2 rounded-xl px-4 py-3 text-center ${verdictClasses}`}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={VERDICT_SPRING}
          >
            <h3 id="reveal-title" className="text-2xl font-black tracking-tight">
              {verdict.title}
            </h3>
            <p className="text-sm opacity-90">{verdict.detail}</p>
          </motion.div>

          <ul className="divide-y divide-gray-100 px-4 py-2 dark:divide-gray-700/60">
            {showerFirst(seats, reveal.showerId).map((playerId, rowIndex) => {
              const identity = playersById[playerId];
              const isShower = playerId === reveal.showerId;
              const penalised = isShower && !reveal.correct;
              return (
                <li key={playerId} className="py-3">
                  <div className="mb-2 flex items-center gap-2">
                    <Avatar
                      name={identity?.name ?? 'Player'}
                      profilePicUrl={identity?.profilePicUrl}
                      size={28}
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold text-gray-900 dark:text-white">
                      {identity?.name ?? 'Player'}
                      {playerId === viewerId && (
                        <span className="ml-1 text-xs font-normal text-gray-500">(you)</span>
                      )}
                      {isShower && (
                        <span className="ml-2 rounded-full bg-amber-100 px-1.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                          SHOW
                        </span>
                      )}
                    </span>
                    <span className="text-sm text-gray-500 dark:text-gray-400">
                      hand {reveal.totals[playerId]}
                    </span>
                    <span
                      className={`min-w-[3rem] rounded-lg px-2 py-0.5 text-center text-lg font-black tabular-nums ${scoreBadgeClasses(
                        isShower,
                        penalised
                      )}`}
                    >
                      {reveal.scores[playerId]}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5" style={{ perspective: 800 }}>
                    {sortShowdownHand(reveal.hands[playerId] ?? []).map((card, cardIndex) => (
                      <motion.div
                        key={card}
                        initial={{ rotateY: 180, opacity: 0 }}
                        animate={{ rotateY: 0, opacity: 1 }}
                        transition={{
                          delay: rowIndex * ROW_STAGGER_SECONDS + cardIndex * CARD_STAGGER_SECONDS,
                          duration: 0.35,
                        }}
                      >
                        <PlayingCard code={card} size="sm" jokerRank={jokerRank} />
                      </motion.div>
                    ))}
                    {(reveal.hands[playerId] ?? []).length === 0 && (
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        No cards left
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {reveal.lapTotals && (
            <div className="px-4 pb-2">
              <LapTotalsChart
                lapTotals={reveal.lapTotals}
                seats={seats}
                showerId={reveal.showerId}
                playersById={playersById}
              />
            </div>
          )}

          <div className="border-t border-gray-100 p-4 dark:border-gray-700/60">{dealControl}</div>
        </motion.div>
      </motion.div>
    </MotionConfig>
  );
}

export function DealButton({
  label,
  busy,
  onDeal,
}: {
  label: string;
  busy: boolean;
  onDeal: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onDeal}
      disabled={busy}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white shadow transition hover:bg-blue-700 disabled:opacity-50"
    >
      <Shuffle className="h-5 w-5" aria-hidden />
      {busy ? 'Shuffling...' : label}
    </button>
  );
}
