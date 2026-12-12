import type { LeaderboardMetric, LeaderboardRow, PodiumCounts } from '@/types';
import { matchWinRate, strikeRate } from '@/lib/domain/winRates';
import { isRankable, shortfallToRank } from '@/lib/domain/leaderboardQualification';
import { ALL_GAMES_KEY } from '@/lib/games/catalog';
import { displayUncertainty } from '@/lib/domain/rating';

export interface RankableStats {
  userId: string;
  rating: number;
  ratingUncertainty: number;
  matchWinRate: number;
  matchWins: number;
  gameWinRate: number;
  podiums: PodiumCounts;
  gamesWon: number;
  gamesPlayed: number;
  matchesPlayed: number;
  streaks?: CurrentStreaks;
}

export interface CurrentStreaks {
  currentGameStreak: number;
  currentMatchStreak: number;
}

export interface RankableIdentity {
  name: string;
  username: string;
  profilePicUrl: string | null;
}

type MetricKey =
  | 'rating'
  | 'matchWins'
  | 'matchWinRate'
  | 'matchesPlayed'
  | 'gamesWon'
  | 'gameWinRate'
  | 'gamesPlayed';

export const METRIC_SORT_KEYS: Record<LeaderboardMetric, [MetricKey, MetricKey]> = {
  rating: ['rating', 'matchWins'],
  winPct: ['matchWinRate', 'matchesPlayed'],
  gameWinPct: ['gameWinRate', 'gamesPlayed'],
  matchWins: ['matchWins', 'rating'],
  gamesWon: ['gamesWon', 'matchWins'],
};

interface FormatTotals {
  matchesPlayed: number;
  matchWins: number;
  gamesWon: number;
  gamesPlayed: number;
}

export interface LeaderboardSource extends FormatTotals {
  userId: string;
  rating: number;
  sigma?: number;
  podiums: PodiumCounts;
  streaks?: CurrentStreaks;
  ratingsByGame?: Record<
    string,
    { rating: number; sigma?: number; ratedMatches: number; record?: FormatTotals }
  >;
}

const EMPTY_TOTALS: FormatTotals = { matchesPlayed: 0, matchWins: 0, gamesWon: 0, gamesPlayed: 0 };
const UNRANKED_SORT_POSITION = Number.POSITIVE_INFINITY;

function toRankable(
  source: LeaderboardSource,
  rating: number,
  sigma: number | undefined,
  totals: FormatTotals
): RankableStats {
  return {
    userId: source.userId,
    rating,
    ratingUncertainty: displayUncertainty(sigma),
    matchWinRate: matchWinRate(totals.matchWins, totals.matchesPlayed),
    matchWins: totals.matchWins,
    gameWinRate: strikeRate(totals.gamesWon, totals.gamesPlayed),
    podiums: source.podiums,
    gamesWon: totals.gamesWon,
    gamesPlayed: totals.gamesPlayed,
    matchesPlayed: totals.matchesPlayed,
    streaks: source.streaks,
  };
}

export function rankableStatsFor(source: LeaderboardSource, gameKey: string): RankableStats | null {
  if (gameKey === ALL_GAMES_KEY) return toRankable(source, source.rating, source.sigma, source);
  const format = source.ratingsByGame?.[gameKey];
  if (!format || format.ratedMatches <= 0) return null;
  return toRankable(source, format.rating, format.sigma, format.record ?? EMPTY_TOTALS);
}

export function compareByMetric(
  metric: LeaderboardMetric,
  a: RankableStats,
  b: RankableStats
): number {
  for (const key of METRIC_SORT_KEYS[metric]) {
    if (a[key] !== b[key]) return b[key] - a[key];
  }
  return 0;
}

export function ratingAheadFilter(stats: Pick<RankableStats, 'rating' | 'matchWins'>) {
  return {
    $or: [
      { rating: { $gt: stats.rating } },
      { rating: stats.rating, matchWins: { $gt: stats.matchWins } },
    ],
  };
}

export function toLeaderboardRow(
  rank: number | null,
  shortfall: number,
  stats: RankableStats,
  identity: RankableIdentity,
  viewerId: string
): LeaderboardRow {
  return {
    rank,
    shortfallToRank: shortfall,
    userId: stats.userId,
    name: identity.name,
    username: identity.username,
    profilePicUrl: identity.profilePicUrl,
    rating: stats.rating,
    ratingUncertainty: stats.ratingUncertainty,
    matchWinRate: stats.matchWinRate,
    matchWins: stats.matchWins,
    gameWinRate: stats.gameWinRate,
    podiums: stats.podiums,
    gamesWon: stats.gamesWon,
    gamesPlayed: stats.gamesPlayed,
    matchesPlayed: stats.matchesPlayed,
    currentGameStreak: stats.streaks?.currentGameStreak ?? 0,
    currentMatchStreak: stats.streaks?.currentMatchStreak ?? 0,
    isSelf: stats.userId === viewerId,
  };
}

function compareRows(metric: LeaderboardMetric, a: LeaderboardRow, b: LeaderboardRow): number {
  const rankA = a.rank ?? UNRANKED_SORT_POSITION;
  const rankB = b.rank ?? UNRANKED_SORT_POSITION;
  if (rankA !== rankB) return rankA - rankB;
  return compareByMetric(metric, a, b) || a.name.localeCompare(b.name);
}

export function sortRows(metric: LeaderboardMetric, rows: LeaderboardRow[]): LeaderboardRow[] {
  return [...rows].sort((a, b) => compareRows(metric, a, b));
}

export function rankByMetric(
  metric: LeaderboardMetric,
  entries: Array<{ stats: RankableStats; identity: RankableIdentity }>,
  viewerId: string
): LeaderboardRow[] {
  const qualified = entries.filter(({ stats }) => isRankable(metric, stats));
  const unqualified = entries.filter(({ stats }) => !isRankable(metric, stats));

  const rankedRows = qualified.map(({ stats, identity }) => {
    const ahead = qualified.filter((other) => compareByMetric(metric, other.stats, stats) < 0);
    return toLeaderboardRow(ahead.length + 1, 0, stats, identity, viewerId);
  });
  const unrankedRows = unqualified.map(({ stats, identity }) =>
    toLeaderboardRow(null, shortfallToRank(metric, stats), stats, identity, viewerId)
  );
  return sortRows(metric, [...rankedRows, ...unrankedRows]);
}

export interface LeaderboardResult {
  rows: LeaderboardRow[];
  self: LeaderboardRow | null;
}

export function buildLeaderboard(
  metric: LeaderboardMetric,
  entries: Array<{ stats: RankableStats; identity: RankableIdentity }>,
  viewerId: string,
  limit: number
): LeaderboardResult {
  const ranked = rankByMetric(metric, entries, viewerId);
  return {
    rows: ranked.slice(0, limit),
    self: ranked.find((row) => row.isSelf) ?? null,
  };
}
