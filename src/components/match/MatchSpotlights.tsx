'use client';

import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Avatar from '@/components/common/Avatar';
import { useConfettiBurst } from '@/components/effects/useConfettiBurst';
import { MILESTONE_THEMES } from '@/components/milestones/milestoneStyles';
import { findMilestone } from '@/lib/domain/milestones';
import { recordGoal, recordSpent } from '@/lib/domain/recordCopy';
import { milestoneTagline, roundContextFor } from '@/lib/domain/roundMoments';
import { useMatchCelebrationsQuery } from '@/lib/queries/records';
import { useSpotlightStore } from '@/lib/store/spotlightStore';
import type { MatchCelebration, PlayersById } from '@/types';

const SEEN_KEY_PREFIX = 'match-celebrations-seen:';
const SHOW_FOR_MS = 5500;
const ENDED_SHOW_FOR_MS = 10_000;
const PODIUM_SETTLE_MS = 2_000;
const CARD_SPRING = { type: 'spring', stiffness: 300, damping: 24 } as const;

type RecordSpotlight = Extract<MatchCelebration, { type: 'record' }>;
type MilestoneSpotlight = Extract<MatchCelebration, { type: 'milestone' }>;

function seenKeyFor(matchId: string): string {
  return `${SEEN_KEY_PREFIX}${matchId}`;
}

function readSeen(matchId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(seenKeyFor(matchId)) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function writeSeen(matchId: string, seen: Set<string>): void {
  try {
    localStorage.setItem(seenKeyFor(matchId), JSON.stringify(Array.from(seen)));
  } catch {
    return;
  }
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function RecordFace({ celebration, viewerId, playersById }: { celebration: RecordSpotlight; viewerId?: string; playersById: PlayersById }) {
  const { record } = celebration;
  const isSelf = celebration.userId === viewerId;
  const previous = record.previous;
  return (
    <div className="flex flex-col items-center text-center text-amber-950">
      <p className="text-xs font-black uppercase tracking-[0.3em]">New record</p>
      <div className="relative mt-4">
        <Avatar
          name={celebration.userName}
          profilePicUrl={playersById[celebration.userId]?.profilePicUrl}
          size={88}
          className="ring-4 ring-white/80"
        />
        <span aria-hidden className="absolute -bottom-2 -right-3 text-4xl drop-shadow">
          🏆
        </span>
      </div>
      <p className="mt-4 text-2xl font-black leading-tight">{isSelf ? 'You did it!' : celebration.userName}</p>
      <p className="mt-1 text-sm font-semibold">Fastest to {recordGoal(record.kind, record.threshold)}</p>
      <p className="mt-3 text-5xl font-black tabular-nums leading-none">{record.count.toLocaleString('en-IN')}</p>
      <p className="text-sm font-semibold opacity-80">{recordSpent(record.kind, record.count).replace(/^in /, '')}</p>
      <p className="mt-4 rounded-full bg-white/40 px-4 py-1.5 text-sm font-bold">
        {previous
          ? `Beat ${firstName(previous.name)}'s ${previous.count.toLocaleString('en-IN')}`
          : 'First ever to get there'}
      </p>
    </div>
  );
}

function MilestoneFace({ celebration, isSelf, tagline }: { celebration: MilestoneSpotlight; isSelf: boolean; tagline: string }) {
  const milestone = findMilestone(celebration.milestoneId)!;
  const theme = MILESTONE_THEMES[milestone.color];
  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-xs font-black uppercase tracking-[0.3em]">🎉 {isSelf ? 'You' : celebration.userName} unlocked</p>
      <div
        aria-hidden
        className={`mt-4 flex h-24 w-24 items-center justify-center rounded-3xl text-6xl ring-4 ${theme.heroBubble}`}
      >
        {milestone.emoji}
      </div>
      <p className="mt-4 text-2xl font-black leading-tight">{milestone.title}</p>
      <p className="mt-1 text-sm opacity-90">
        {milestone.tier} · {milestone.trackLabel}
      </p>
      <p className="mt-4 rounded-full bg-white/25 px-4 py-1.5 text-sm font-semibold italic">{tagline}</p>
    </div>
  );
}

function cardSurface(spotlight: MatchCelebration): string {
  if (spotlight.type === 'record') return 'bg-gradient-to-br from-amber-200 via-amber-300 to-orange-400';
  return MILESTONE_THEMES[findMilestone(spotlight.milestoneId)!.color].card;
}

function canShow(celebration: MatchCelebration): boolean {
  return celebration.type === 'record' || findMilestone(celebration.milestoneId) !== undefined;
}

function usePodiumSettled(active: boolean): boolean {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!active) {
      setSettled(false);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), PODIUM_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  return settled;
}

function CardProgressBar({ durationMs }: { durationMs: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 overflow-hidden rounded-b-3xl bg-white/30">
      <motion.div
        className="h-full origin-left bg-white/90"
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: durationMs / 1000, ease: 'linear' }}
      />
    </div>
  );
}

interface MatchSpotlightsProps {
  matchId: string;
  currentUserId?: string;
  playersById: PlayersById;
  rounds: Parameters<typeof roundContextFor>[1];
  roster: Parameters<typeof roundContextFor>[2];
  rankPreference: 'highest-first' | 'lowest-first';
  tiebreakers: string[];
  matchEnded: boolean;
}

export default function MatchSpotlights({
  matchId,
  currentUserId,
  playersById,
  rounds,
  roster,
  rankPreference,
  tiebreakers,
  matchEnded,
}: MatchSpotlightsProps) {
  const reduceMotion = useReducedMotion();
  const roundMomentActive = useSpotlightStore((state) => state.roundMomentActive);
  const celebrationsHeld = useSpotlightStore((state) => state.celebrationsHeld);
  const { data: celebrations = [] } = useMatchCelebrationsQuery(matchId);
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const podiumSettled = usePodiumSettled(matchEnded && !celebrationsHeld);

  useEffect(() => {
    setSeen(readSeen(matchId));
  }, [matchId]);

  const queue = useMemo<MatchCelebration[]>(() => {
    if (!seen) return [];
    return celebrations.filter((celebration) => canShow(celebration) && !seen.has(celebration.id));
  }, [seen, celebrations]);

  const waiting = roundMomentActive || celebrationsHeld || (matchEnded && !podiumSettled);
  const current = waiting ? null : queue[0] ?? null;
  const displayMs = matchEnded ? ENDED_SHOW_FOR_MS : SHOW_FOR_MS;
  useConfettiBurst(current?.id);

  const dismiss = useCallback(() => {
    if (!current) return;
    setSeen((previous) => {
      const next = new Set(previous ?? []);
      next.add(current.id);
      writeSeen(matchId, next);
      return next;
    });
  }, [current, matchId]);

  const dismissAll = useCallback(() => {
    setSeen((previous) => {
      const next = new Set(previous ?? []);
      queue.forEach((celebration) => next.add(celebration.id));
      writeSeen(matchId, next);
      return next;
    });
  }, [queue, matchId]);

  const skipCard = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    dismiss();
  };

  const skipAll = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    dismissAll();
  };

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(dismiss, displayMs);
    return () => window.clearTimeout(timer);
  }, [current, dismiss, displayMs]);

  return (
    <AnimatePresence>
      {current && (
        <div key="spotlights" aria-live="polite" className="fixed inset-0 z-[78] flex items-center justify-center p-4">
          <motion.div
            aria-hidden
            onClick={dismiss}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-gray-950/45 backdrop-blur-[2px]"
          />
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              onClick={dismiss}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7, rotate: -4 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -20 }}
              transition={CARD_SPRING}
              className={`relative w-full max-w-md overflow-hidden rounded-3xl p-8 pb-10 shadow-2xl ring-4 ring-white/50 ${cardSurface(current)}`}
            >
              {current.type === 'record' ? (
                <RecordFace celebration={current} viewerId={currentUserId} playersById={playersById} />
              ) : (
                <MilestoneFace
                  celebration={current}
                  isSelf={current.userId === currentUserId}
                  tagline={milestoneTagline(
                    roundContextFor(current.userId, rounds, roster, rankPreference, tiebreakers)
                  )}
                />
              )}
              <p className="mt-6 text-center text-[11px] font-semibold opacity-70">
                {queue.length > 1 ? `${queue.length - 1} more · ` : ''}Tap to continue
              </p>
              <div className="mt-3 flex items-center justify-center gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={skipCard}
                  className="rounded-full bg-white/40 px-4 py-1.5 transition hover:bg-white/60"
                >
                  Skip
                </button>
                {queue.length > 1 && (
                  <button
                    type="button"
                    onClick={skipAll}
                    className="rounded-full bg-white/25 px-4 py-1.5 transition hover:bg-white/45"
                  >
                    Skip all
                  </button>
                )}
              </div>
              <CardProgressBar durationMs={displayMs} />
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
}
