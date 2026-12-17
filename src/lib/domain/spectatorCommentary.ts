import type { ShowdownCardCode, ShowdownRank } from '@/lib/cards/showdownCards';
import { showdownHandTotal } from '@/lib/cards/showdownCards';
import type { OnlineRoundHistory } from '@/types';
import { moveQualityForRound, type TurnMoveQuality } from './moveQuality';
import type { OnlineTableView, PublicTableEvent } from './onlineShowdown';

export const MOVE_RATING_VISIBLE_MS = 3000;
export const BEST_MOVE_LABEL = 'Best move';
export const WEAKER_MOVE_LABEL = 'Weaker move';
export const DISCARD_CARD_STAGGER_SECONDS = 0.06;
export const DRAW_FLIGHT_DELAY_SECONDS = 0.5;

const LABEL_SEPARATOR = ': ';
const MINUS_SIGN = '−';
const PUT_DOWN_EVENT_KIND = 'put-down';
const EVENT_SEQ_TO_TURN_INDEX = 1;
const EVENT_KEY_SEPARATOR = ':';

export interface SpectatorHands {
  allHands: Record<string, ShowdownCardCode[]>;
  upcomingCards: ShowdownCardCode[];
}

export type CommentaryTableView = OnlineTableView & Partial<SpectatorHands>;

export type SpectatorCommentaryTable = OnlineTableView & SpectatorHands;

export interface CommentaryView {
  spectatorsSeeHands: boolean;
  table: CommentaryTableView | null;
}

export type MoveRatingTone = 'best' | 'weaker';

export interface MoveRatingLabel {
  tone: MoveRatingTone;
  text: string;
}

export interface FlightPoint {
  x: number;
  y: number;
}

export interface FlightPoints {
  seat: FlightPoint;
  pile: FlightPoint;
  deck: FlightPoint;
}

export interface CardFlightPlan {
  code: ShowdownCardCode | null;
  from: FlightPoint;
  to: FlightPoint;
  delaySeconds: number;
}

export function hasSpectatorHands(
  table: CommentaryTableView | null
): table is SpectatorCommentaryTable {
  return !!table && !!table.allHands && !!table.upcomingCards;
}

export function commentaryTableFor(
  view: CommentaryView,
  viewerIsSeated: boolean
): SpectatorCommentaryTable | null {
  if (!view.spectatorsSeeHands || viewerIsSeated) return null;
  return hasSpectatorHands(view.table) ? view.table : null;
}

export function runningTotalOf(hand: readonly ShowdownCardCode[], jokerRank: ShowdownRank): number {
  return showdownHandTotal([...hand], jokerRank);
}

export function moveRatingLabelFor(
  turn: Pick<TurnMoveQuality, 'isBestMove' | 'regret'> | null
): MoveRatingLabel | null {
  if (!turn) return null;
  if (turn.isBestMove) return { tone: 'best', text: BEST_MOVE_LABEL };
  const regretPoints = Math.round(turn.regret);
  return {
    tone: 'weaker',
    text: `${WEAKER_MOVE_LABEL}${LABEL_SEPARATOR}${MINUS_SIGN}${regretPoints}`,
  };
}

export function currentRoundTurnQuality(
  rounds: readonly OnlineRoundHistory[],
  dealNumber: number,
  turnIndex: number
): TurnMoveQuality | null {
  const currentRound = rounds.find((round) => round.dealNumber === dealNumber);
  if (!currentRound) return null;
  const quality = moveQualityForRound(currentRound);
  return quality?.turns.find((turn) => turn.turnIndex === turnIndex) ?? null;
}

export function latestPutDownRating(
  rounds: readonly OnlineRoundHistory[],
  dealNumber: number,
  event: PublicTableEvent | null
): MoveRatingLabel | null {
  if (!event || event.kind !== PUT_DOWN_EVENT_KIND) return null;
  const turnIndex = event.seq - EVENT_SEQ_TO_TURN_INDEX;
  return moveRatingLabelFor(currentRoundTurnQuality(rounds, dealNumber, turnIndex));
}

export function tableEventKeyOf(
  table: Pick<OnlineTableView, 'dealNumber' | 'lastEvent'>
): string | null {
  if (!table.lastEvent) return null;
  return `${table.dealNumber}${EVENT_KEY_SEPARATOR}${table.lastEvent.seq}`;
}

export function putDownFlightPlans(
  event: PublicTableEvent,
  points: FlightPoints
): CardFlightPlan[] {
  if (event.kind !== PUT_DOWN_EVENT_KIND) return [];
  const discardPlans = event.discard.map((code, index) => ({
    code,
    from: points.seat,
    to: points.pile,
    delaySeconds: index * DISCARD_CARD_STAGGER_SECONDS,
  }));
  if (event.pick !== 'closed') return discardPlans;
  return [
    ...discardPlans,
    { code: null, from: points.deck, to: points.seat, delaySeconds: DRAW_FLIGHT_DELAY_SECONDS },
  ];
}
