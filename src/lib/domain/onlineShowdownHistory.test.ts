import { describe, expect, it } from 'vitest';
import { expandCompactCards, compactCards, toCompactCard } from '@/lib/cards/compactCards';
import { buildShoe, rankOf, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import {
  applyPutDown,
  applyShow,
  startRound,
  turnPlayerOf,
  type ShowdownReveal,
  type ShowdownTable,
} from './onlineShowdown';
import { buildRoundHistory } from './onlineShowdownHistory';

const MATCH_ID = 'match-1';
const DEAL_NUMBER = 3;
const NOW = new Date('2026-12-07T10:00:00Z');
const P1 = 'p1';
const P2 = 'p2';
const P3 = 'p3';
const SEATS = [P1, P2, P3];
const FULL_GAME_MOVES = 7;
const SHOE_COMPACT_LENGTH = 108;
const SHUFFLED_DECK: ShowdownCardCode[] = buildShoe(1);

function freshRound(): ShowdownTable {
  return startRound({
    round: 1,
    dealNumber: DEAL_NUMBER,
    decks: 1,
    seats: SEATS,
    shuffledDeck: SHUFFLED_DECK,
  });
}

function revealOf(table: ShowdownTable): ShowdownReveal {
  if (!table.reveal) throw new Error('expected a revealed table');
  return table.reveal;
}

function playLegalMove(table: ShowdownTable): ShowdownTable {
  const playerId = turnPlayerOf(table);
  const [card] = table.hands[playerId];
  const openCard = table.openPile[table.openPile.length - 1];
  const matchesOpenCard = rankOf(card) === rankOf(openCard);
  return applyPutDown(
    table,
    playerId,
    { discard: [card], pick: matchesOpenCard ? null : 'closed' },
    () => 0
  );
}

function playMoves(table: ShowdownTable, count: number): ShowdownTable {
  let current = table;
  for (let move = 0; move < count; move += 1) current = playLegalMove(current);
  return current;
}

describe('buildRoundHistory', () => {
  it('stores the deal exactly as it was dealt from the shuffled deck', () => {
    const history = buildRoundHistory({
      matchId: MATCH_ID,
      dealNumber: DEAL_NUMBER,
      table: freshRound(),
      outcome: 'cancelled',
      now: NOW,
    });

    expect(history).toMatchObject({
      _id: 'match-1:3',
      matchId: MATCH_ID,
      dealNumber: DEAL_NUMBER,
      round: 1,
      decks: 1,
      createdAt: NOW,
      endedAt: NOW,
      outcome: 'cancelled',
      jokerCard: '9H',
      jokerRank: '9',
      firstOpenCard: 'TH',
      firstPlayerId: P1,
      laps: 0,
      show: null,
      moves: 0,
    });
    expect(history.deckOrder).toHaveLength(SHOE_COMPACT_LENGTH);
    expect(history.deckOrder).toBe(compactCards(SHUFFLED_DECK));
    expect(history.players).toEqual([
      {
        userId: P1,
        seat: 0,
        initialHand: 'AS4S7STSKS3H6H',
        initialTotal: 41,
        finalHand: null,
        finalTotal: null,
        lapTotals: [],
        score: null,
        calledShow: false,
      },
      {
        userId: P2,
        seat: 1,
        initialHand: '2S5S8SJSAH4H7H',
        initialTotal: 37,
        finalHand: null,
        finalTotal: null,
        lapTotals: [],
        score: null,
        calledShow: false,
      },
      {
        userId: P3,
        seat: 2,
        initialHand: '3S6S9SQS2H5H8H',
        initialTotal: 34,
        finalHand: null,
        finalTotal: null,
        lapTotals: [],
        score: null,
        calledShow: false,
      },
    ]);
  });

  it('records a full game, its show and every lap total', () => {
    const played = playMoves(freshRound(), FULL_GAME_MOVES);
    const showerId = turnPlayerOf(played);
    const shown = applyShow(played, showerId);
    const reveal = revealOf(shown);
    const history = buildRoundHistory({
      matchId: MATCH_ID,
      dealNumber: DEAL_NUMBER,
      table: shown,
      outcome: 'show',
      now: NOW,
    });

    expect(history.moves).toBe(FULL_GAME_MOVES);
    expect(history.laps).toBe(shown.lapSnapshots.length);
    expect(history.laps).toBeGreaterThanOrEqual(2);
    expect(expandCompactCards(history.deckOrder)).toEqual(SHUFFLED_DECK.map(toCompactCard));

    for (const player of history.players) {
      expect(player.lapTotals).toEqual(reveal.lapTotals?.[player.userId]);
      expect(player.lapTotals).toHaveLength(history.laps + 1);
      expect(player.lapTotals[player.lapTotals.length - 1]).toBe(reveal.totals[player.userId]);
      expect(player.finalTotal).toBe(reveal.totals[player.userId]);
      expect(player.finalHand).toBe(compactCards(reveal.hands[player.userId]));
      expect(player.score).toBe(reveal.scores[player.userId]);
      expect(player.calledShow).toBe(player.userId === showerId);
    }

    const otherTotals = SEATS.filter((seat) => seat !== showerId).map(
      (seat) => reveal.totals[seat]
    );
    const lowestOtherTotal = Math.min(...otherTotals);
    expect(history.show).toEqual({
      userId: showerId,
      lap: shown.lap,
      total: reveal.totals[showerId],
      lowestOtherTotal,
      correct: reveal.correct,
      margin: lowestOtherTotal - reveal.totals[showerId],
    });
  });

  it('reports a safe show with a positive margin', () => {
    const table: ShowdownTable = {
      ...freshRound(),
      hands: { [P1]: ['AS.0', '2S.0'], [P2]: ['KS.0'], [P3]: ['4S.0'] },
    };
    const history = buildRoundHistory({
      matchId: MATCH_ID,
      dealNumber: DEAL_NUMBER,
      table: applyShow(table, P1),
      outcome: 'show',
      now: NOW,
    });

    expect(history.show).toEqual({
      userId: P1,
      lap: 1,
      total: 3,
      lowestOtherTotal: 4,
      correct: true,
      margin: 1,
    });
    expect(history.players[0]).toMatchObject({
      finalHand: 'AS2S',
      finalTotal: 3,
      lapTotals: [3],
      score: 0,
      calledShow: true,
    });
    expect(history.players[1]).toMatchObject({ finalHand: 'KS', finalTotal: 10, score: 10 });
  });

  it('reports a wrong show with a negative margin and the penalised score', () => {
    const table: ShowdownTable = {
      ...freshRound(),
      hands: { [P1]: ['KS.0'], [P2]: ['2S.0'], [P3]: ['AS.0'] },
    };
    const history = buildRoundHistory({
      matchId: MATCH_ID,
      dealNumber: DEAL_NUMBER,
      table: applyShow(table, P1),
      outcome: 'show',
      now: NOW,
    });

    expect(history.show).toMatchObject({ total: 10, lowestOtherTotal: 1, correct: false, margin: -9 });
    expect(history.players[0]).toMatchObject({ score: 60, calledShow: true });
  });

  it('keeps only completed laps for a cancelled deal', () => {
    const played = playMoves(freshRound(), FULL_GAME_MOVES);
    const history = buildRoundHistory({
      matchId: MATCH_ID,
      dealNumber: DEAL_NUMBER,
      table: played,
      outcome: 'cancelled',
      now: NOW,
    });

    expect(history.show).toBeNull();
    expect(history.moves).toBe(FULL_GAME_MOVES);
    for (const player of history.players) {
      expect(player.finalHand).toBeNull();
      expect(player.finalTotal).toBeNull();
      expect(player.score).toBeNull();
      expect(player.lapTotals).toHaveLength(history.laps);
    }
  });
});
