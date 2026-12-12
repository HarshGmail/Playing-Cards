import type { LeaderboardMetric } from '@/types';

export const MIN_MATCHES_FOR_MATCH_WIN_PERCENT = 7;
export const MIN_ROUNDS_FOR_GAME_WIN_PERCENT = 30;

export interface PlayedCounts {
  matchesPlayed: number;
  gamesPlayed: number;
}

interface SampleRule {
  minimum: number;
  countOf: (played: PlayedCounts) => number;
  unit: { singular: string; plural: string };
}

const SAMPLE_RULES: Partial<Record<LeaderboardMetric, SampleRule>> = {
  winPct: {
    minimum: MIN_MATCHES_FOR_MATCH_WIN_PERCENT,
    countOf: (played) => played.matchesPlayed,
    unit: { singular: 'match', plural: 'matches' },
  },
  gameWinPct: {
    minimum: MIN_ROUNDS_FOR_GAME_WIN_PERCENT,
    countOf: (played) => played.gamesPlayed,
    unit: { singular: 'game', plural: 'games' },
  },
};

export function shortfallToRank(metric: LeaderboardMetric, played: PlayedCounts): number {
  const rule = SAMPLE_RULES[metric];
  return rule ? Math.max(rule.minimum - rule.countOf(played), 0) : 0;
}

export function isRankable(metric: LeaderboardMetric, played: PlayedCounts): boolean {
  return shortfallToRank(metric, played) === 0;
}

export function needsMoreToRankText(metric: LeaderboardMetric, shortfall: number): string | null {
  const rule = SAMPLE_RULES[metric];
  if (!rule || shortfall <= 0) return null;
  const unit = shortfall === 1 ? rule.unit.singular : rule.unit.plural;
  return `Needs ${shortfall} more ${unit} to rank`;
}
