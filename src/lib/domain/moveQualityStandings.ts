import type { OnlineRoundHistory } from '@/types';
import type { PlayerMoveQuality } from './moveQuality';

export const EMPTY_VALUE_TEXT = '—';
export const LUCK_METER_RANGE = 3;
export const LUCK_METER_TITLE =
  'Luck: + means unlucky, the closed draws added more points than expected. - means luckier. Expected = average of the unseen deck cards.';

const SHOWN_OUTCOME = 'show';

export interface ShownRound extends OnlineRoundHistory {
  show: { userId: string; correct: boolean };
}

export interface StandingMoveQualityView {
  bestMoveText: string;
  luckText: string;
  luckMeterPosition: number | null;
  luckTitle: string;
}

const NO_MOVE_QUALITY_VIEW: StandingMoveQualityView = {
  bestMoveText: EMPTY_VALUE_TEXT,
  luckText: EMPTY_VALUE_TEXT,
  luckMeterPosition: null,
  luckTitle: LUCK_METER_TITLE,
};

export function isShownRound(round: OnlineRoundHistory): round is ShownRound {
  return round.outcome === SHOWN_OUTCOME && round.show !== null;
}

export function formatBestMovePct(value: number | null): string {
  return value === null ? EMPTY_VALUE_TEXT : `${Math.round(value)}%`;
}

export function formatLuck(value: number | null): string {
  if (value === null) return EMPTY_VALUE_TEXT;
  return value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1);
}

export function luckMeterPosition(luck: number): number {
  const clamped = Math.min(Math.max(luck, -LUCK_METER_RANGE), LUCK_METER_RANGE);
  return clamped / LUCK_METER_RANGE;
}

export function hasScoredMoves(rows: PlayerMoveQuality[]): boolean {
  return rows.some((row) => row.turns > 0);
}

export function standingMoveQualityView(
  row: PlayerMoveQuality | undefined
): StandingMoveQualityView {
  if (row === undefined) return NO_MOVE_QUALITY_VIEW;
  return {
    bestMoveText: formatBestMovePct(row.bestMovePct),
    luckText: formatLuck(row.luck),
    luckMeterPosition: row.luck === null ? null : luckMeterPosition(row.luck),
    luckTitle: LUCK_METER_TITLE,
  };
}

export function standingMoveQualityByPlayer(
  rows: PlayerMoveQuality[]
): Map<string, StandingMoveQualityView> {
  return new Map(rows.map((row) => [row.userId, standingMoveQualityView(row)]));
}
