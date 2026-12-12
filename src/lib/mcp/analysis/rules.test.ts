import { describe, expect, it } from 'vitest';
import {
  CLOSED_DRAW_REGRET_LIMIT,
  MAX_LINES_PER_SECTION,
  MIN_DRAWS_FOR_SPLIT,
  MIN_RATED_ROUNDS,
  MIN_SHOWS_FOR_RATE,
  MISSED_SHOWS_PER_ROUND_LIMIT,
  OPEN_DRAW_REGRET_STRENGTH,
  STRONG_BEST_MOVE_PCT,
  STRONG_SHOW_SUCCESS_RATE,
  WEAK_BEST_MOVE_PCT,
  WRONG_SHOW_RATE_LIMIT,
  sampleWarningFor,
  strengthsFor,
  weaknessesFor,
  type ReviewSummary,
} from './rules';

const NEUTRAL_BEST_MOVE_PCT = (STRONG_BEST_MOVE_PCT + WEAK_BEST_MOVE_PCT) / 2;
const ENOUGH_ROUNDS = 10;

function neutralSummary(overrides: Partial<ReviewSummary> = {}): ReviewSummary {
  return {
    rounds_played: ENOUGH_ROUNDS,
    shows_called: 0,
    correct_shows: 0,
    wrong_shows: 0,
    show_success_rate: null,
    avg_show_total: null,
    avg_show_lap: null,
    missed_winning_shows: 0,
    ideal_show_wins: 0,
    best_move_pct: NEUTRAL_BEST_MOVE_PCT,
    avg_regret: 1,
    luck_on_deck_draws: null,
    open_pile_draws: 0,
    deck_draws: 0,
    avg_regret_open_draws: null,
    avg_regret_closed_draws: null,
    ...overrides,
  };
}

describe('sampleWarningFor', () => {
  it('returns no warning at the minimum number of rated rounds', () => {
    expect(sampleWarningFor(neutralSummary({ rounds_played: MIN_RATED_ROUNDS }))).toBeNull();
  });

  it('warns below the minimum and names the minimum', () => {
    const warning = sampleWarningFor(neutralSummary({ rounds_played: MIN_RATED_ROUNDS - 1 }));

    expect(warning).toEqual({
      rounds_played: MIN_RATED_ROUNDS - 1,
      minimum_rounds: MIN_RATED_ROUNDS,
      message: expect.stringContaining(`${MIN_RATED_ROUNDS}`),
    });
  });
});

describe('strengthsFor', () => {
  it('returns nothing for a small sample, even with a perfect record', () => {
    const summary = neutralSummary({
      rounds_played: MIN_RATED_ROUNDS - 1,
      shows_called: 4,
      correct_shows: 4,
      show_success_rate: 1,
      best_move_pct: 100,
    });

    expect(strengthsFor(summary)).toEqual([]);
  });

  it('praises a correct Show rate at the strong threshold, once there are enough Shows', () => {
    const atThreshold = neutralSummary({
      shows_called: 5,
      correct_shows: 4,
      show_success_rate: STRONG_SHOW_SUCCESS_RATE,
    });
    const tooFewShows = neutralSummary({
      shows_called: MIN_SHOWS_FOR_RATE - 1,
      correct_shows: MIN_SHOWS_FOR_RATE - 1,
      show_success_rate: 1,
    });
    const belowThreshold = neutralSummary({
      shows_called: 5,
      correct_shows: 3,
      show_success_rate: 0.6,
    });

    expect(strengthsFor(atThreshold)).toEqual(['Right on 4 of 5 Shows (80%).']);
    expect(strengthsFor(tooFewShows)).toEqual([]);
    expect(strengthsFor(belowThreshold)).toEqual([]);
  });

  it('praises a best-move rate at the strong threshold', () => {
    expect(strengthsFor(neutralSummary({ best_move_pct: STRONG_BEST_MOVE_PCT }))).toEqual([
      `Best move on ${STRONG_BEST_MOVE_PCT}% of turns.`,
    ]);
    expect(strengthsFor(neutralSummary({ best_move_pct: STRONG_BEST_MOVE_PCT - 1 }))).toEqual([]);
  });

  it('praises low regret on open-pile picks only with enough open-pile draws', () => {
    const lowRegret = neutralSummary({
      open_pile_draws: MIN_DRAWS_FOR_SPLIT,
      avg_regret_open_draws: OPEN_DRAW_REGRET_STRENGTH,
    });
    const fewDraws = neutralSummary({
      open_pile_draws: MIN_DRAWS_FOR_SPLIT - 1,
      avg_regret_open_draws: 0,
    });

    expect(strengthsFor(lowRegret)).toEqual([
      `Open-pile picks cost ${OPEN_DRAW_REGRET_STRENGTH.toFixed(1)} points of regret on average.`,
    ]);
    expect(strengthsFor(fewDraws)).toEqual([]);
  });

  it('keeps at most the configured number of lines', () => {
    const summary = neutralSummary({
      shows_called: 5,
      correct_shows: 5,
      show_success_rate: 1,
      best_move_pct: 90,
      open_pile_draws: 9,
      avg_regret_open_draws: 0,
    });

    expect(strengthsFor(summary)).toHaveLength(MAX_LINES_PER_SECTION);
  });
});

describe('weaknessesFor', () => {
  it('returns nothing for a small sample, even with a poor record', () => {
    const summary = neutralSummary({
      rounds_played: 1,
      shows_called: 3,
      wrong_shows: 3,
      best_move_pct: 0,
    });

    expect(weaknessesFor(summary)).toEqual([]);
  });

  it('flags wrong Shows only above the rate limit', () => {
    const shows = MIN_SHOWS_FOR_RATE * 4;
    const atLimit = neutralSummary({
      shows_called: shows,
      wrong_shows: shows * WRONG_SHOW_RATE_LIMIT,
      correct_shows: shows - shows * WRONG_SHOW_RATE_LIMIT,
    });
    const aboveLimit = neutralSummary({
      shows_called: shows,
      wrong_shows: shows * WRONG_SHOW_RATE_LIMIT + 1,
      correct_shows: shows - shows * WRONG_SHOW_RATE_LIMIT - 1,
    });

    expect(weaknessesFor(atLimit)).toEqual([]);
    expect(weaknessesFor(aboveLimit)).toEqual([
      expect.stringContaining(`Wrong Show on ${shows * WRONG_SHOW_RATE_LIMIT + 1} of ${shows}`),
    ]);
  });

  it('flags missed winning Shows at the per-round limit', () => {
    const rounds = ENOUGH_ROUNDS;
    const atLimit = neutralSummary({
      rounds_played: rounds,
      missed_winning_shows: rounds * MISSED_SHOWS_PER_ROUND_LIMIT,
    });
    const belowLimit = neutralSummary({
      rounds_played: rounds,
      missed_winning_shows: rounds * MISSED_SHOWS_PER_ROUND_LIMIT - 1,
    });

    expect(weaknessesFor(atLimit)).toEqual([expect.stringContaining('no Show')]);
    expect(weaknessesFor(belowLimit)).toEqual([]);
  });

  it('flags regret on deck draws only above the limit and with enough deck draws', () => {
    const costly = neutralSummary({
      deck_draws: MIN_DRAWS_FOR_SPLIT,
      avg_regret_closed_draws: CLOSED_DRAW_REGRET_LIMIT + 0.5,
    });
    const atLimit = neutralSummary({
      deck_draws: MIN_DRAWS_FOR_SPLIT,
      avg_regret_closed_draws: CLOSED_DRAW_REGRET_LIMIT,
    });
    const fewDraws = neutralSummary({
      deck_draws: MIN_DRAWS_FOR_SPLIT - 1,
      avg_regret_closed_draws: CLOSED_DRAW_REGRET_LIMIT + 5,
    });

    expect(weaknessesFor(costly)).toEqual([expect.stringContaining('Deck draws cost')]);
    expect(weaknessesFor(atLimit)).toEqual([]);
    expect(weaknessesFor(fewDraws)).toEqual([]);
  });

  it('flags a best-move rate below the weak threshold', () => {
    expect(weaknessesFor(neutralSummary({ best_move_pct: WEAK_BEST_MOVE_PCT - 1 }))).toEqual([
      `Best move on only ${WEAK_BEST_MOVE_PCT - 1}% of turns.`,
    ]);
    expect(weaknessesFor(neutralSummary({ best_move_pct: WEAK_BEST_MOVE_PCT }))).toEqual([]);
  });

  it('keeps the first configured lines in priority order when many rules fire', () => {
    const shows = 4;
    const summary = neutralSummary({
      rounds_played: ENOUGH_ROUNDS,
      shows_called: shows,
      wrong_shows: shows,
      correct_shows: 0,
      missed_winning_shows: ENOUGH_ROUNDS * 2,
      deck_draws: 9,
      avg_regret_closed_draws: CLOSED_DRAW_REGRET_LIMIT + 3,
      best_move_pct: 10,
    });
    const lines = weaknessesFor(summary);

    expect(lines).toHaveLength(MAX_LINES_PER_SECTION);
    expect(lines[0]).toContain('Wrong Show');
    expect(lines[1]).toContain('no Show');
    expect(lines[2]).toContain('Deck draws cost');
  });
});
