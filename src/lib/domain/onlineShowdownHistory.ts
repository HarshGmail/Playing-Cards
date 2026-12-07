import type {
  OnlineShowdownRound,
  OnlineShowdownRoundPlayer,
  OnlineShowdownRoundShow,
} from '@/lib/db/collections';
import { compactCards, toCompactCard } from '@/lib/cards/compactCards';
import { showdownHandTotal, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import {
  completedLapTotalsOf,
  dealHands,
  dealOrderFor,
  type ShowdownReveal,
  type ShowdownTable,
} from './onlineShowdown';

export type RoundOutcome = OnlineShowdownRound['outcome'];

export interface BuildRoundHistoryInput {
  matchId: string;
  dealNumber: number;
  table: ShowdownTable;
  outcome: RoundOutcome;
  now: Date;
}

export function roundHistoryIdFor(matchId: string, dealNumber: number): string {
  return `${matchId}:${dealNumber}`;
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
    moves: table.moveCount,
  };
}
