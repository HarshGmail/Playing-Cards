import type { OnlineShowdownRound } from '@/lib/db/collections';
import {
  analysableRoundOf,
  matchMoveQuality,
  moveQualityForRound,
  showOpportunities,
  type PlayerMoveQuality,
  type ShowOpportunity,
  type TurnMoveQuality,
} from '@/lib/domain/moveQuality';
import { parseMove, type MovePick } from '@/lib/domain/onlineShowdownHistory';
import {
  sampleWarningFor,
  strengthsFor,
  weaknessesFor,
  type ReviewSummary,
  type SampleWarning,
} from './rules';

export type GamePhase = 'early' | 'middle' | 'late';

export interface MistakeEntry {
  match_id: string;
  deal_number: number;
  move_index: number;
  move: string;
  best_move: string;
  regret: number;
  phase: GamePhase;
}

export interface MissedShowEntry {
  match_id: string;
  deal_number: number;
  move_index: number;
  lap: number;
  hand_total: number;
  lowest_other_total: number;
}

export interface ShowdownReview {
  summary: ReviewSummary;
  sample: SampleWarning | null;
  strengths: string[];
  weaknesses: string[];
  mistakes: MistakeEntry[];
  missedShows: MissedShowEntry[];
}

export interface ShowdownReviewInput {
  playerId: string;
  rounds: OnlineShowdownRound[];
  topN: number;
}

interface SeatedRound {
  round: OnlineShowdownRound;
  seat: number;
}

interface PlayerTurn {
  round: OnlineShowdownRound;
  turn: TurnMoveQuality;
  pick: MovePick;
}

interface PlayerOpportunity {
  round: OnlineShowdownRound;
  opportunity: ShowOpportunity;
}

const SHOWN_OUTCOME = 'show';
const OPEN_PICK: MovePick = 'open';
const CLOSED_PICK: MovePick = 'closed';
const DECIMAL_PLACES = 2;
const DECIMAL_SCALE = 10 ** DECIMAL_PLACES;
const MIDDLE_PHASE_FIRST_LAP = 2;
const LATE_PHASE_FIRST_LAP = 3;

function roundDecimals(value: number): number {
  return Math.round(value * DECIMAL_SCALE) / DECIMAL_SCALE;
}

function roundedOrNull(value: number | null): number | null {
  return value === null ? null : roundDecimals(value);
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

function phaseOf(lap: number): GamePhase {
  if (lap >= LATE_PHASE_FIRST_LAP) return 'late';
  if (lap >= MIDDLE_PHASE_FIRST_LAP) return 'middle';
  return 'early';
}

function seatOf(round: OnlineShowdownRound, playerId: string): number | null {
  return round.players.find((player) => player.userId === playerId)?.seat ?? null;
}

function seatedRoundsOf(rounds: OnlineShowdownRound[], playerId: string): SeatedRound[] {
  return rounds.flatMap((round) => {
    if (round.outcome !== SHOWN_OUTCOME || analysableRoundOf(round) === null) return [];
    const seat = seatOf(round, playerId);
    return seat === null ? [] : [{ round, seat }];
  });
}

function playerTurnsOf({ round, seat }: SeatedRound): PlayerTurn[] {
  const quality = moveQualityForRound(round);
  if (quality === null) return [];
  return quality.turns
    .filter((turn) => turn.seat === seat)
    .map((turn) => ({ round, turn, pick: parseMove(round.moves[turn.turnIndex]).pick }));
}

function playerOpportunitiesOf({ round, seat }: SeatedRound): PlayerOpportunity[] {
  const analysable = analysableRoundOf(round);
  if (analysable === null) return [];
  return showOpportunities(analysable)
    .filter((opportunity) => opportunity.seat === seat)
    .map((opportunity) => ({ round, opportunity }));
}

function summaryOf(
  rounds: OnlineShowdownRound[],
  playerId: string,
  turns: PlayerTurn[],
  quality: PlayerMoveQuality | undefined
): ReviewSummary {
  const shows = rounds.flatMap((round) =>
    round.show && round.show.userId === playerId ? [round.show] : []
  );
  const correctShows = shows.filter((show) => show.correct).length;
  const openTurns = turns.filter((entry) => entry.pick === OPEN_PICK);
  const deckTurns = turns.filter((entry) => entry.pick === CLOSED_PICK);
  return {
    rounds_played: rounds.length,
    shows_called: shows.length,
    correct_shows: correctShows,
    wrong_shows: shows.length - correctShows,
    show_success_rate: roundedOrNull(ratio(correctShows, shows.length)),
    avg_show_total: roundedOrNull(average(shows.map((show) => show.total))),
    avg_show_lap: roundedOrNull(average(shows.map((show) => show.lap))),
    missed_winning_shows: quality?.missedWinningShows ?? 0,
    ideal_show_wins: quality?.idealShowWins ?? 0,
    best_move_pct: roundedOrNull(quality?.bestMovePct ?? null),
    avg_regret: roundedOrNull(quality?.avgRegret ?? null),
    luck_on_deck_draws: roundedOrNull(quality?.luck ?? null),
    open_pile_draws: openTurns.length,
    deck_draws: deckTurns.length,
    avg_regret_open_draws: roundedOrNull(average(openTurns.map((entry) => entry.turn.regret))),
    avg_regret_closed_draws: roundedOrNull(average(deckTurns.map((entry) => entry.turn.regret))),
  };
}

function mistakeOf({ round, turn }: PlayerTurn): MistakeEntry {
  return {
    match_id: round.matchId,
    deal_number: round.dealNumber,
    move_index: turn.turnIndex,
    move: round.moves[turn.turnIndex],
    best_move: turn.bestDescription,
    regret: roundDecimals(turn.regret),
    phase: phaseOf(turn.lap),
  };
}

function missedShowOf({ round, opportunity }: PlayerOpportunity): MissedShowEntry {
  return {
    match_id: round.matchId,
    deal_number: round.dealNumber,
    move_index: opportunity.turnIndex,
    lap: opportunity.lap,
    hand_total: opportunity.total,
    lowest_other_total: opportunity.lowestOtherTotal,
  };
}

export function buildShowdownReview({ playerId, rounds, topN }: ShowdownReviewInput): ShowdownReview {
  const seated = seatedRoundsOf(rounds, playerId);
  const turns = seated.flatMap(playerTurnsOf);
  const opportunities = seated.flatMap(playerOpportunitiesOf);
  const quality = matchMoveQuality(seated.map((entry) => entry.round)).find(
    (entry) => entry.userId === playerId
  );
  const summary = summaryOf(
    seated.map((entry) => entry.round),
    playerId,
    turns,
    quality
  );
  const mistakes = turns
    .filter((entry) => !entry.turn.isBestMove)
    .sort((first, second) => second.turn.regret - first.turn.regret)
    .slice(0, topN)
    .map(mistakeOf);
  const missedShows = opportunities
    .filter((entry) => !entry.opportunity.showed)
    .slice(0, topN)
    .map(missedShowOf);
  return {
    summary,
    sample: sampleWarningFor(summary),
    strengths: strengthsFor(summary),
    weaknesses: weaknessesFor(summary),
    mistakes,
    missedShows,
  };
}
