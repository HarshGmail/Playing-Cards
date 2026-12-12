import { describe, expect, it } from 'vitest';
import type { PlayerMoveQuality } from './moveQuality';
import {
  EMPTY_VALUE_TEXT,
  LUCK_METER_TITLE,
  formatBestMovePct,
  formatLuck,
  hasScoredMoves,
  luckMeterPosition,
  standingMoveQualityByPlayer,
  standingMoveQualityView,
} from './moveQualityStandings';

function rowOf(overrides: Partial<PlayerMoveQuality> = {}): PlayerMoveQuality {
  return {
    userId: 'player-a',
    rounds: 1,
    idealShowWins: 0,
    roundsWon: 0,
    wrongShows: 0,
    turns: 4,
    bestMoves: 3,
    regretTotal: 2,
    closedDraws: 2,
    luckTotal: -1,
    missedWinningShows: 0,
    bestMovePct: 75,
    avgRegret: 0.5,
    luck: -0.5,
    ...overrides,
  };
}

describe('formatBestMovePct', () => {
  it('rounds to a whole percent', () => {
    expect(formatBestMovePct(66.6)).toBe('67%');
    expect(formatBestMovePct(33.2)).toBe('33%');
  });

  it('shows the empty value when there are no put-downs', () => {
    expect(formatBestMovePct(null)).toBe(EMPTY_VALUE_TEXT);
  });
});

describe('formatLuck', () => {
  it('prefixes positive values with a plus sign', () => {
    expect(formatLuck(1.24)).toBe('+1.2');
  });

  it('keeps the minus sign on negative values and shows zero unsigned', () => {
    expect(formatLuck(-0.8)).toBe('-0.8');
    expect(formatLuck(0)).toBe('0.0');
  });

  it('shows the empty value without closed draws', () => {
    expect(formatLuck(null)).toBe(EMPTY_VALUE_TEXT);
  });
});

describe('luckMeterPosition', () => {
  it('maps values inside the range linearly onto -1..1', () => {
    expect(luckMeterPosition(0)).toBe(0);
    expect(luckMeterPosition(1.5)).toBe(0.5);
    expect(luckMeterPosition(-1.5)).toBe(-0.5);
  });

  it('clamps extreme luck to the ends of the meter', () => {
    expect(luckMeterPosition(3)).toBe(1);
    expect(luckMeterPosition(12)).toBe(1);
    expect(luckMeterPosition(-7)).toBe(-1);
  });
});

describe('standingMoveQualityView', () => {
  it('maps a player with moves to rounded text, signed luck and a meter position', () => {
    const view = standingMoveQualityView(rowOf({ bestMovePct: 66.6, luck: -2.4 }));
    expect(view.bestMoveText).toBe('67%');
    expect(view.luckText).toBe('-2.4');
    expect(view.luckMeterPosition).toBeCloseTo(-0.8);
    expect(view.luckTitle).toBe(LUCK_METER_TITLE);
  });

  it('shows the empty value and no meter for a player with no put-downs yet', () => {
    expect(standingMoveQualityView(rowOf({ turns: 0, bestMovePct: null, luck: null }))).toEqual({
      bestMoveText: EMPTY_VALUE_TEXT,
      luckText: EMPTY_VALUE_TEXT,
      luckMeterPosition: null,
      luckTitle: LUCK_METER_TITLE,
    });
  });

  it('shows the empty value for a player missing from the match rows', () => {
    expect(standingMoveQualityView(undefined)).toEqual({
      bestMoveText: EMPTY_VALUE_TEXT,
      luckText: EMPTY_VALUE_TEXT,
      luckMeterPosition: null,
      luckTitle: LUCK_METER_TITLE,
    });
  });

  it('clamps the meter for an extreme luck value while keeping the exact text', () => {
    const view = standingMoveQualityView(rowOf({ luck: 6.3 }));
    expect(view.luckText).toBe('+6.3');
    expect(view.luckMeterPosition).toBe(1);
  });
});

describe('hasScoredMoves', () => {
  it('is false with no rows or only rows without put-downs', () => {
    expect(hasScoredMoves([])).toBe(false);
    expect(hasScoredMoves([rowOf({ turns: 0 })])).toBe(false);
  });

  it('is true once any player has a put-down', () => {
    expect(hasScoredMoves([rowOf({ turns: 0 }), rowOf({ userId: 'b', turns: 1 })])).toBe(true);
  });
});

describe('standingMoveQualityByPlayer', () => {
  it('keys each view by player id', () => {
    const views = standingMoveQualityByPlayer([
      rowOf({ userId: 'a', bestMovePct: 50 }),
      rowOf({ userId: 'b', bestMovePct: 100 }),
    ]);
    expect(views.get('a')?.bestMoveText).toBe('50%');
    expect(views.get('b')?.bestMoveText).toBe('100%');
    expect(views.has('c')).toBe(false);
  });
});
