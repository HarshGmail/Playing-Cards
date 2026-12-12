export const MIN_RATED_ROUNDS = 5;
export const MIN_SHOWS_FOR_RATE = 3;
export const MIN_DRAWS_FOR_SPLIT = 5;
export const MAX_LINES_PER_SECTION = 3;

export const STRONG_SHOW_SUCCESS_RATE = 0.8;
export const WRONG_SHOW_RATE_LIMIT = 0.25;
export const MISSED_SHOWS_PER_ROUND_LIMIT = 1;
export const STRONG_BEST_MOVE_PCT = 60;
export const WEAK_BEST_MOVE_PCT = 40;
export const OPEN_DRAW_REGRET_STRENGTH = 1;
export const CLOSED_DRAW_REGRET_LIMIT = 2;

const PERCENT = 100;
const WRONG_SHOW_PENALTY_POINTS = 50;
const ONE_DECIMAL_PLACES = 1;

export interface ReviewSummary {
  rounds_played: number;
  shows_called: number;
  correct_shows: number;
  wrong_shows: number;
  show_success_rate: number | null;
  avg_show_total: number | null;
  avg_show_lap: number | null;
  missed_winning_shows: number;
  ideal_show_wins: number;
  best_move_pct: number | null;
  avg_regret: number | null;
  luck_on_deck_draws: number | null;
  open_pile_draws: number;
  deck_draws: number;
  avg_regret_open_draws: number | null;
  avg_regret_closed_draws: number | null;
}

export interface SampleWarning {
  rounds_played: number;
  minimum_rounds: number;
  message: string;
}

type ReviewRule = (summary: ReviewSummary) => string | null;

function percentOf(fraction: number): number {
  return Math.round(fraction * PERCENT);
}

function oneDecimal(value: number): string {
  return value.toFixed(ONE_DECIMAL_PLACES);
}

export function sampleWarningFor(summary: ReviewSummary): SampleWarning | null {
  if (summary.rounds_played >= MIN_RATED_ROUNDS) return null;
  return {
    rounds_played: summary.rounds_played,
    minimum_rounds: MIN_RATED_ROUNDS,
    message: `Only ${summary.rounds_played} rated rounds so far. Strengths and weaknesses start at ${MIN_RATED_ROUNDS}.`,
  };
}

function strongShowsLine(summary: ReviewSummary): string | null {
  const rate = summary.show_success_rate;
  if (summary.shows_called < MIN_SHOWS_FOR_RATE || rate === null) return null;
  if (rate < STRONG_SHOW_SUCCESS_RATE) return null;
  return `Right on ${summary.correct_shows} of ${summary.shows_called} Shows (${percentOf(rate)}%).`;
}

function strongBestMoveLine(summary: ReviewSummary): string | null {
  const pct = summary.best_move_pct;
  if (pct === null || pct < STRONG_BEST_MOVE_PCT) return null;
  return `Best move on ${Math.round(pct)}% of turns.`;
}

function lowRegretOpenPileLine(summary: ReviewSummary): string | null {
  const regret = summary.avg_regret_open_draws;
  if (summary.open_pile_draws < MIN_DRAWS_FOR_SPLIT || regret === null) return null;
  if (regret > OPEN_DRAW_REGRET_STRENGTH) return null;
  return `Open-pile picks cost ${oneDecimal(regret)} points of regret on average.`;
}

function wrongShowsLine(summary: ReviewSummary): string | null {
  if (summary.shows_called < MIN_SHOWS_FOR_RATE) return null;
  const rate = summary.wrong_shows / summary.shows_called;
  if (rate <= WRONG_SHOW_RATE_LIMIT) return null;
  return `Wrong Show on ${summary.wrong_shows} of ${summary.shows_called} calls (${percentOf(rate)}%). Each adds ${WRONG_SHOW_PENALTY_POINTS} points.`;
}

function missedShowsLine(summary: ReviewSummary): string | null {
  if (summary.rounds_played === 0) return null;
  const perRound = summary.missed_winning_shows / summary.rounds_played;
  if (perRound < MISSED_SHOWS_PER_ROUND_LIMIT) return null;
  return `Lowest hand but no Show ${summary.missed_winning_shows} times (${oneDecimal(perRound)} per round).`;
}

function closedDrawsLine(summary: ReviewSummary): string | null {
  const regret = summary.avg_regret_closed_draws;
  if (summary.deck_draws < MIN_DRAWS_FOR_SPLIT || regret === null) return null;
  if (regret <= CLOSED_DRAW_REGRET_LIMIT) return null;
  return `Deck draws cost ${oneDecimal(regret)} points of regret on average. Check the open card first.`;
}

function weakBestMoveLine(summary: ReviewSummary): string | null {
  const pct = summary.best_move_pct;
  if (pct === null || pct >= WEAK_BEST_MOVE_PCT) return null;
  return `Best move on only ${Math.round(pct)}% of turns.`;
}

const STRENGTH_RULES: ReviewRule[] = [strongShowsLine, strongBestMoveLine, lowRegretOpenPileLine];
const WEAKNESS_RULES: ReviewRule[] = [wrongShowsLine, missedShowsLine, closedDrawsLine, weakBestMoveLine];

function linesFrom(summary: ReviewSummary, rules: ReviewRule[]): string[] {
  if (sampleWarningFor(summary) !== null) return [];
  return rules
    .map((rule) => rule(summary))
    .filter((line): line is string => line !== null)
    .slice(0, MAX_LINES_PER_SECTION);
}

export function strengthsFor(summary: ReviewSummary): string[] {
  return linesFrom(summary, STRENGTH_RULES);
}

export function weaknessesFor(summary: ReviewSummary): string[] {
  return linesFrom(summary, WEAKNESS_RULES);
}
