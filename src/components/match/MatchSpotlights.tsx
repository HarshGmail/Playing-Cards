'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Avatar from '@/components/common/Avatar';
import { useConfettiBurst } from '@/components/effects/useConfettiBurst';
import { MILESTONE_THEMES } from '@/components/milestones/milestoneStyles';
import { findMilestone } from '@/lib/domain/milestones';
import { recordGoal, recordSpent } from '@/lib/domain/recordCopy';
import { milestoneTagline, roundContextFor } from '@/lib/domain/roundMoments';
import { useMatchCelebrationsQuery, useMatchRecordsQuery } from '@/lib/queries/records';
import { useSpotlightStore } from '@/lib/store/spotlightStore';
import type { MatchCelebration, PlayersById, RecordSetView } from '@/types';

const SEEN_KEY_PREFIX = 'match-celebrations-seen:';
const SHOW_FOR_MS = 5500;
const CARD_SPRING = { type: 'spring', stiffness: 300, damping: 24 } as const;

type Spotlight =
  | { id: string; kind: 'record'; record: RecordSetView }
  | { id: string; kind: 'milestone'; celebration: MatchCelebration };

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

function recordSpotlightId(record: RecordSetView): string {
  return `record:${record.kind}:${record.threshold}:${record.holder.userId}:${record.holder.count}`;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function RecordFace({ record, viewerId, playersById }: { record: RecordSetView; viewerId?: string; playersById: PlayersById }) {
  const isSelf = record.holder.userId === viewerId;
  const previous = record.previous;
  return (
    <div className="flex flex-col items-center text-center text-amber-950">
      <p className="text-xs font-black uppercase tracking-[0.3em]">New record</p>
      <div className="relative mt-4">
        <Avatar
          name={record.holder.name}
          profilePicUrl={record.holder.profilePicUrl ?? playersById[record.holder.userId]?.profilePicUrl}
          size={88}
          className="ring-4 ring-white/80"
        />
        <span aria-hidden className="absolute -bottom-2 -right-3 text-4xl drop-shadow">
          🏆
        </span>
      </div>
      <p className="mt-4 text-2xl font-black leading-tight">{isSelf ? 'You did it!' : record.holder.name}</p>
      <p className="mt-1 text-sm font-semibold">Fastest to {recordGoal(record.kind, record.threshold)}</p>
      <p className="mt-3 text-5xl font-black tabular-nums leading-none">{record.holder.count.toLocaleString('en-IN')}</p>
      <p className="text-sm font-semibold opacity-80">{recordSpent(record.kind, record.holder.count).replace(/^in /, '')}</p>
      <p className="mt-4 rounded-full bg-white/40 px-4 py-1.5 text-sm font-bold">
        {previous
          ? `Beat ${firstName(previous.name)}'s ${previous.count.toLocaleString('en-IN')}`
          : 'First ever to get there'}
      </p>
    </div>
  );
}

function MilestoneFace({ celebration, isSelf, tagline }: { celebration: MatchCelebration; isSelf: boolean; tagline: string }) {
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

function cardSurface(spotlight: Spotlight): string {
  if (spotlight.kind === 'record') return 'bg-gradient-to-br from-amber-200 via-amber-300 to-orange-400';
  const milestone = findMilestone(spotlight.celebration.milestoneId)!;
  return MILESTONE_THEMES[milestone.color].card;
}

interface MatchSpotlightsProps {
  matchId: string;
  currentUserId?: string;
  roundsPlayed: number;
  status: 'active' | 'ended';
  playersById: PlayersById;
  rounds: Parameters<typeof roundContextFor>[1];
  roster: Parameters<typeof roundContextFor>[2];
  rankPreference: 'highest-first' | 'lowest-first';
  tiebreakers: string[];
}

export default function MatchSpotlights({
  matchId,
  currentUserId,
  roundsPlayed,
  status,
  playersById,
  rounds,
  roster,
  rankPreference,
  tiebreakers,
}: MatchSpotlightsProps) {
  const reduceMotion = useReducedMotion();
  const roundMomentActive = useSpotlightStore((state) => state.roundMomentActive);
  const { data: celebrations = [] } = useMatchCelebrationsQuery(matchId);
  const { data: records } = useMatchRecordsQuery(matchId, roundsPlayed, status);
  const [seen, setSeen] = useState<Set<string> | null>(null);

  useEffect(() => {
    setSeen(readSeen(matchId));
  }, [matchId]);

  const queue = useMemo<Spotlight[]>(() => {
    if (!seen) return [];
    const recordSpotlights: Spotlight[] = (records?.recordsSet ?? []).map((record) => ({
      id: recordSpotlightId(record),
      kind: 'record',
      record,
    }));
    const milestoneSpotlights: Spotlight[] = celebrations
      .filter((celebration) => findMilestone(celebration.milestoneId))
      .map((celebration) => ({ id: celebration.id, kind: 'milestone', celebration }));
    return [...recordSpotlights, ...milestoneSpotlights].filter((spotlight) => !seen.has(spotlight.id));
  }, [seen, records, celebrations]);

  const current = roundMomentActive ? null : queue[0] ?? null;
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

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(dismiss, SHOW_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [current, dismiss]);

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
            <motion.button
              key={current.id}
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7, rotate: -4 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -20 }}
              transition={CARD_SPRING}
              className={`relative w-full max-w-md rounded-3xl p-8 shadow-2xl ring-4 ring-white/50 ${cardSurface(current)}`}
            >
              {current.kind === 'record' ? (
                <RecordFace record={current.record} viewerId={currentUserId} playersById={playersById} />
              ) : (
                <MilestoneFace
                  celebration={current.celebration}
                  isSelf={current.celebration.userId === currentUserId}
                  tagline={milestoneTagline(
                    roundContextFor(current.celebration.userId, rounds, roster, rankPreference, tiebreakers)
                  )}
                />
              )}
              <p className="mt-6 text-center text-[11px] font-semibold opacity-70">
                {queue.length > 1 ? `${queue.length - 1} more · ` : ''}Tap to continue
              </p>
            </motion.button>
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
}
