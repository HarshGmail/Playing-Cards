import { unstable_cache } from 'next/cache';
import { getMatches, getScores, getUsers } from '@/lib/db/collections';
import {
  buildPublicStats,
  PUBLIC_STATS_REVALIDATE_SECONDS,
  type PublicMatchRounds,
  type PublicMatchSummary,
  type PublicStats,
} from '@/lib/domain/publicStats';

const ROUNDS_PER_MATCH_PIPELINE = [
  { $group: { _id: { matchId: '$matchId', round: '$round' } } },
  { $group: { _id: '$_id.matchId', rounds: { $sum: 1 } } },
];

const LIVE_MATCH_SUMMARY_PIPELINE = [
  { $match: { deletedAt: null } },
  {
    $project: {
      _id: 0,
      matchId: { $toString: '$_id' },
      gameType: 1,
      gameLabel: 1,
      playMode: 1,
      playerIds: { $ifNull: ['$roster.userId', []] },
    },
  },
];

const AGGREGATE_OPTIONS = { allowDiskUse: true };

interface RoundsPerMatchRow {
  _id: string;
  rounds: number;
}

async function loadRoundsByMatch(): Promise<PublicMatchRounds[]> {
  const rows = await (await getScores())
    .aggregate<RoundsPerMatchRow>(ROUNDS_PER_MATCH_PIPELINE, AGGREGATE_OPTIONS)
    .toArray();
  return rows.map((row) => ({ matchId: row._id, rounds: row.rounds }));
}

async function loadMatchSummaries(): Promise<PublicMatchSummary[]> {
  return (await getMatches())
    .aggregate<PublicMatchSummary>(LIVE_MATCH_SUMMARY_PIPELINE, AGGREGATE_OPTIONS)
    .toArray();
}

async function loadPlayerCount(): Promise<number> {
  return (await getUsers()).countDocuments({});
}

export async function loadPublicStats(): Promise<PublicStats> {
  const [playerCount, matches, roundsByMatch] = await Promise.all([
    loadPlayerCount(),
    loadMatchSummaries(),
    loadRoundsByMatch(),
  ]);
  return buildPublicStats({ playerCount, matches, roundsByMatch });
}

export function loadCachedPublicStats(): Promise<PublicStats> {
  return unstable_cache(loadPublicStats, ['public-stats'], {
    revalidate: PUBLIC_STATS_REVALIDATE_SECONDS,
  })();
}
