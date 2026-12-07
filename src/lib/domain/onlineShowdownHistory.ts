import type {
  OnlineShowdownRound,
  OnlineShowdownRoundPlayer,
  OnlineShowdownRoundShow,
} from '@/lib/db/collections';
import {
  compactCardTotal,
  compactCards,
  expandCompactCards,
  toCompactCard,
} from '@/lib/cards/compactCards';
import {
  showdownHandTotal,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import {
  completedLapTotalsOf,
  dealHands,
  dealOrderFor,
  type PickSource,
  type ShowdownReveal,
  type ShowdownTable,
  type TableEvent,
} from './onlineShowdown';

export type RoundOutcome = OnlineShowdownRound['outcome'];

export type MovePick = PickSource | 'none' | 'show';

export interface BuildRoundHistoryInput {
  matchId: string;
  dealNumber: number;
  table: ShowdownTable;
  outcome: RoundOutcome;
  now: Date;
}

export interface ParsedMove {
  seat: number;
  down: string;
  pick: MovePick;
  got: string | null;
  penalty: { seat: number; cards: string } | null;
}

export interface ReplayedMoveState {
  seat: number;
  held: string;
  open: string | null;
  down: string;
  pick: MovePick;
  got: string | null;
  kept: string;
  total: number;
}

const SEAT_RADIX = 36;
const PENALTY_MARK = '!';
const PICK_MARKS: Record<MovePick, string> = {
  open: 'o',
  closed: 'c',
  none: '-',
  show: '*',
};
const PICK_MARK_CHARS = Object.values(PICK_MARKS).join('');
const PICKS_WITH_GAIN: MovePick[] = ['open', 'closed'];
const COMPACT_CARD_LENGTH = 2;

export function roundHistoryIdFor(matchId: string, dealNumber: number): string {
  return `${matchId}:${dealNumber}`;
}

function seatChar(seat: number): string {
  return seat.toString(SEAT_RADIX);
}

function seatFromChar(char: string): number {
  return parseInt(char, SEAT_RADIX);
}

function movePickOf(event: TableEvent): MovePick {
  if (event.kind === 'show') return 'show';
  return event.pick ?? 'none';
}

function gainedCardOf(event: TableEvent): ShowdownCardCode | null {
  return event.pickedOpenCard ?? event.drawnCard;
}

function penaltyCodeOf(event: TableEvent, seatIndexOf: (playerId: string) => number): string {
  if (event.pickTwoPlayerId === null) return '';
  const hitSeat = seatChar(seatIndexOf(event.pickTwoPlayerId));
  return `${PENALTY_MARK}${hitSeat}${compactCards(event.penaltyCards)}`;
}

export function encodeMove(
  event: TableEvent,
  seatIndexOf: (playerId: string) => number
): string {
  const gained = gainedCardOf(event);
  return [
    seatChar(seatIndexOf(event.playerId)),
    compactCards(event.discard),
    PICK_MARKS[movePickOf(event)],
    gained === null ? '' : toCompactCard(gained),
    penaltyCodeOf(event, seatIndexOf),
  ].join('');
}

function pickFromMark(mark: string): MovePick {
  const pick = (Object.keys(PICK_MARKS) as MovePick[]).find((key) => PICK_MARKS[key] === mark);
  if (pick === undefined) throw new Error(`Unknown move mark "${mark}"`);
  return pick;
}

function pickMarkIndexOf(move: string): number {
  for (let index = 1; index < move.length; index += 1) {
    if (PICK_MARK_CHARS.includes(move[index])) return index;
  }
  throw new Error(`Move "${move}" has no pick mark`);
}

function parsePenalty(text: string): { seat: number; cards: string } {
  return { seat: seatFromChar(text[0]), cards: text.slice(1) };
}

export function parseMove(move: string): ParsedMove {
  const pickIndex = pickMarkIndexOf(move);
  const pick = pickFromMark(move[pickIndex]);
  const afterPick = move.slice(pickIndex + 1);
  const gainLength = PICKS_WITH_GAIN.includes(pick) ? COMPACT_CARD_LENGTH : 0;
  const rest = afterPick.slice(gainLength);
  return {
    seat: seatFromChar(move[0]),
    down: move.slice(1, pickIndex),
    pick,
    got: gainLength > 0 ? afterPick.slice(0, gainLength) : null,
    penalty: rest.startsWith(PENALTY_MARK) ? parsePenalty(rest.slice(1)) : null,
  };
}

function lapTotalsFor(
  table: ShowdownTable,
  playerId: string,
  finalTotal: number | null
): number[] {
  const completed = completedLapTotalsOf(table, playerId);
  return finalTotal === null ? completed : [...completed, finalTotal];
}

function playerHistoryFor(
  table: ShowdownTable,
  reveal: ShowdownReveal | null,
  initialHands: Record<string, ShowdownCardCode[]>,
  playerId: string,
  seat: number
): OnlineShowdownRoundPlayer {
  const initialHand = initialHands[playerId];
  const finalTotal = reveal ? reveal.totals[playerId] : null;
  return {
    userId: playerId,
    seat,
    initialHand: compactCards(initialHand),
    initialTotal: showdownHandTotal(initialHand, table.jokerRank),
    finalHand: reveal ? compactCards(reveal.hands[playerId]) : null,
    finalTotal,
    lapTotals: lapTotalsFor(table, playerId, finalTotal),
    score: reveal ? reveal.scores[playerId] : null,
    calledShow: reveal?.showerId === playerId,
  };
}

function showHistoryFor(table: ShowdownTable, reveal: ShowdownReveal): OnlineShowdownRoundShow {
  const showerTotal = reveal.totals[reveal.showerId];
  const otherTotals = Object.entries(reveal.totals)
    .filter(([playerId]) => playerId !== reveal.showerId)
    .map(([, total]) => total);
  const lowestOtherTotal = Math.min(...otherTotals);
  return {
    userId: reveal.showerId,
    lap: table.lap,
    total: showerTotal,
    lowestOtherTotal,
    correct: reveal.correct,
    margin: lowestOtherTotal - showerTotal,
  };
}

export function buildRoundHistory({
  matchId,
  dealNumber,
  table,
  outcome,
  now,
}: BuildRoundHistoryInput): OnlineShowdownRound {
  const dealt = dealHands(table.shuffledDeck, dealOrderFor(table.seats, table.firstSeat));
  const reveal = outcome === 'show' ? table.reveal : null;
  const seatIndexOf = (playerId: string) => table.seats.indexOf(playerId);
  return {
    _id: roundHistoryIdFor(matchId, dealNumber),
    matchId,
    dealNumber,
    round: table.round,
    decks: table.decks,
    createdAt: now,
    endedAt: now,
    outcome,
    deckOrder: compactCards(table.shuffledDeck),
    jokerCard: toCompactCard(table.jokerCard),
    jokerRank: table.jokerRank,
    firstOpenCard: toCompactCard(dealt.firstOpenCard),
    firstPlayerId: table.seats[table.firstSeat],
    players: table.seats.map((playerId, seat) =>
      playerHistoryFor(table, reveal, dealt.hands, playerId, seat)
    ),
    laps: table.lapSnapshots.length,
    show: reveal ? showHistoryFor(table, reveal) : null,
    moveCount: table.moveCount,
    moves: table.log.map((event) => encodeMove(event, seatIndexOf)),
  };
}

function removeFirstCard(hand: string[], card: string): string[] {
  const index = hand.indexOf(card);
  if (index < 0) throw new Error(`Card ${card} is not in the hand`);
  return [...hand.slice(0, index), ...hand.slice(index + 1)];
}

function lastCardOf(cards: string[]): string | null {
  return cards.length > 0 ? cards[cards.length - 1] : null;
}

interface PlayedOutRound {
  states: ReplayedMoveState[];
  finalHands: string[][];
}

function playOut(
  round: Pick<OnlineShowdownRound, 'players' | 'moves' | 'firstOpenCard' | 'jokerRank'>
): PlayedOutRound {
  const hands = round.players.map((player) => expandCompactCards(player.initialHand));
  let openTop: string | null = round.firstOpenCard;
  const states = round.moves.map((move) => {
    const parsed = parseMove(move);
    const held = hands[parsed.seat];
    const downCards = expandCompactCards(parsed.down);
    const afterDown = downCards.reduce(removeFirstCard, held);
    const kept = parsed.got === null ? afterDown : [...afterDown, parsed.got];
    hands[parsed.seat] = kept;
    if (parsed.penalty) {
      hands[parsed.penalty.seat] = [
        ...hands[parsed.penalty.seat],
        ...expandCompactCards(parsed.penalty.cards),
      ];
    }
    const state: ReplayedMoveState = {
      seat: parsed.seat,
      held: held.join(''),
      open: openTop,
      down: parsed.down,
      pick: parsed.pick,
      got: parsed.got,
      kept: kept.join(''),
      total: compactCardTotal(kept.join(''), round.jokerRank as ShowdownRank),
    };
    openTop = lastCardOf(downCards) ?? openTop;
    return state;
  });
  return { states, finalHands: hands };
}

export function replayRound(
  round: Pick<OnlineShowdownRound, 'players' | 'moves' | 'firstOpenCard' | 'jokerRank'>
): ReplayedMoveState[] {
  return playOut(round).states;
}

export function replayedFinalHands(
  round: Pick<OnlineShowdownRound, 'players' | 'moves' | 'firstOpenCard' | 'jokerRank'>
): string[][] {
  return playOut(round).finalHands;
}
