import { describe, expect, it } from 'vitest';
import { expandCompactCards, compactCards, toCompactCard } from '@/lib/cards/compactCards';
import { HAND_SIZE, buildShoe, rankOf, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import type { OnlineShowdownRound } from '@/lib/db/collections';
import {
  applyPutDown,
  applyShow,
  startRound,
  turnPlayerOf,
  type ShowdownReveal,
  type ShowdownTable,
  type TableEvent,
} from './onlineShowdown';
import {
  buildRoundHistory,
  encodeMove,
  parseMove,
  replayRound,
  replayedFinalHands,
  type MovePick,
  type ReplayedMoveState,
} from './onlineShowdownHistory';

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
const P1_FIRST_CARD: ShowdownCardCode = '5S.0';
const P2_FIRST_CARD: ShowdownCardCode = 'JH.0';
const P3_FIRST_CARD: ShowdownCardCode = '2C.0';
const P1_SECOND_CARD: ShowdownCardCode = '7H.0';
const JOKER_CARD: ShowdownCardCode = 'KC.0';
const FIRST_OPEN_CARD: ShowdownCardCode = '8D.0';
const SCRIPTED_SHOWER = P3;
const SCRIPTED_MOVE_COUNT = 3;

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

function arrangedShoe(): ShowdownCardCode[] {
  const dealtHead = [P1_FIRST_CARD, P2_FIRST_CARD, P3_FIRST_CARD, P1_SECOND_CARD];
  const placed = [...dealtHead, JOKER_CARD, FIRST_OPEN_CARD];
  const fillers = buildShoe(1).filter((card) => !placed.includes(card));
  const fillersBeforeJoker = HAND_SIZE * SEATS.length - dealtHead.length;
  return [
    ...dealtHead,
    ...fillers.slice(0, fillersBeforeJoker),
    JOKER_CARD,
    FIRST_OPEN_CARD,
    ...fillers.slice(fillersBeforeJoker),
  ];
}

function scriptedGame(): ShowdownTable {
  const started = startRound({
    round: 1,
    dealNumber: DEAL_NUMBER,
    decks: 1,
    seats: SEATS,
    shuffledDeck: arrangedShoe(),
  });
  const afterClosedDraw = applyPutDown(
    started,
    P1,
    { discard: [P1_FIRST_CARD], pick: 'closed' },
    () => 0
  );
  const afterOpenPickAndSkip = applyPutDown(
    afterClosedDraw,
    P2,
    { discard: [P2_FIRST_CARD], pick: 'open' },
    () => 0
  );
  const afterPickTwo = applyPutDown(
    afterOpenPickAndSkip,
    P1,
    { discard: [P1_SECOND_CARD], pick: 'closed' },
    () => 0
  );
  return applyShow(afterPickTwo, SCRIPTED_SHOWER);
}

function historyOf(table: ShowdownTable): OnlineShowdownRound {
  return buildRoundHistory({
    matchId: MATCH_ID,
    dealNumber: DEAL_NUMBER,
    table,
    outcome: 'show',
    now: NOW,
  });
}

function eventOf(overrides: Partial<TableEvent>): TableEvent {
  return {
    seq: 1,
    kind: 'put-down',
    playerId: P1,
    lap: 1,
    discard: [],
    discardKind: 'single',
    matchedOpenCard: false,
    pick: null,
    pickedOpenCard: null,
    drawnCard: null,
    skippedPlayerId: null,
    pickTwoPlayerId: null,
    penaltyCards: [],
    reshuffled: false,
    ...overrides,
  };
}

function seatIndexOf(playerId: string): number {
  return SEATS.indexOf(playerId);
}

function sortedCodes(codes: string[]): string[] {
  return [...codes].sort();
}

function expectConsistentStates(states: ReplayedMoveState[], firstOpenCard: string): void {
  let expectedOpen = firstOpenCard;
  for (const state of states) {
    expect(state.open).toBe(expectedOpen);
    const downCards = expandCompactCards(state.down);
    const heldCount = expandCompactCards(state.held).length;
    const keptCount = expandCompactCards(state.kept).length;
    expect(keptCount).toBe(heldCount - downCards.length + (state.got ? 1 : 0));
    if (downCards.length > 0) expectedOpen = downCards[downCards.length - 1];
  }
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
      moveCount: 0,
      moves: [],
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
    const history = historyOf(shown);

    expect(history.moveCount).toBe(FULL_GAME_MOVES);
    expect(history.moves).toHaveLength(FULL_GAME_MOVES + 1);
    expect(history.moves[history.moves.length - 1]).toBe(`${seatIndexOf(showerId).toString(36)}*`);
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
    expect(history.moveCount).toBe(FULL_GAME_MOVES);
    expect(history.moves).toHaveLength(FULL_GAME_MOVES);
    for (const player of history.players) {
      expect(player.finalHand).toBeNull();
      expect(player.finalTotal).toBeNull();
      expect(player.score).toBeNull();
      expect(player.lapTotals).toHaveLength(history.laps);
    }
    expectConsistentStates(replayRound(history), history.firstOpenCard);
  });
});

const MOVE_EXAMPLES: Array<{
  move: string;
  event: TableEvent;
  parsed: { seat: number; down: string; pick: MovePick; got: string | null; penalty: { seat: number; cards: string } | null };
}> = [
  {
    move: '1KSc4H',
    event: eventOf({ playerId: P2, discard: ['KS.0'], pick: 'closed', drawnCard: '4H.0' }),
    parsed: { seat: 1, down: 'KS', pick: 'closed', got: '4H', penalty: null },
  },
  {
    move: '0QHQDo9S',
    event: eventOf({
      playerId: P1,
      discard: ['QH.0', 'QD.0'],
      discardKind: 'identical-pair',
      pick: 'open',
      pickedOpenCard: '9S.0',
    }),
    parsed: { seat: 0, down: 'QHQD', pick: 'open', got: '9S', penalty: null },
  },
  {
    move: '27Hc2D!0KS3C',
    event: eventOf({
      playerId: P3,
      discard: ['7H.0'],
      pick: 'closed',
      drawnCard: '2D.0',
      pickTwoPlayerId: P1,
      penaltyCards: ['KS.0', '3C.0'],
    }),
    parsed: { seat: 2, down: '7H', pick: 'closed', got: '2D', penalty: { seat: 0, cards: 'KS3C' } },
  },
  {
    move: '1KS-',
    event: eventOf({ playerId: P2, discard: ['KS.0'], pick: null, matchedOpenCard: true }),
    parsed: { seat: 1, down: 'KS', pick: 'none', got: null, penalty: null },
  },
  {
    move: '1KSo4S',
    event: eventOf({
      playerId: P2,
      discard: ['KS.0'],
      pick: 'open',
      pickedOpenCard: '4S.0',
      matchedOpenCard: true,
    }),
    parsed: { seat: 1, down: 'KS', pick: 'open', got: '4S', penalty: null },
  },
  {
    move: '2*',
    event: eventOf({ kind: 'show', playerId: P3, discard: [], discardKind: null }),
    parsed: { seat: 2, down: '', pick: 'show', got: null, penalty: null },
  },
];

describe('move codec', () => {
  it.each(MOVE_EXAMPLES)('round-trips $move', ({ move, event, parsed }) => {
    expect(encodeMove(event, seatIndexOf)).toBe(move);
    expect(parseMove(move)).toEqual(parsed);
  });

  it('reads a seat letter at the front as a seat and never as a pick mark', () => {
    expect(parseMove('cKSc4H')).toEqual({
      seat: 12,
      down: 'KS',
      pick: 'closed',
      got: '4H',
      penalty: null,
    });
    expect(parseMove('oQHo9S')).toEqual({
      seat: 24,
      down: 'QH',
      pick: 'open',
      got: '9S',
      penalty: null,
    });
  });

  it('throws on a move with no pick mark', () => {
    expect(() => parseMove('1KS')).toThrow();
  });
});

describe('replayRound', () => {
  it('replays a real engine game to the final hands in players', () => {
    const history = historyOf(scriptedGame());
    const finalHands = replayedFinalHands(history);

    for (const player of history.players) {
      expect(sortedCodes(finalHands[player.seat])).toEqual(
        sortedCodes(expandCompactCards(player.finalHand ?? ''))
      );
    }
  });

  it('starts from the dealt hands and open card, and keeps sizes and open cards in step', () => {
    const history = historyOf(scriptedGame());
    const states = replayRound(history);

    expect(states).toHaveLength(SCRIPTED_MOVE_COUNT + 1);
    expect(states[0]).toMatchObject({
      seat: 0,
      held: history.players[0].initialHand,
      open: history.firstOpenCard,
      down: '5S',
      pick: 'closed',
      got: '6H',
    });
    expect(states[1]).toMatchObject({ seat: 1, open: '5S', down: 'JH', pick: 'open', got: '5S' });
    expect(states[2]).toMatchObject({ seat: 0, open: 'JH', down: '7H', pick: 'closed' });
    expect(states[3]).toMatchObject({ seat: 2, pick: 'show', down: '', got: null });
    expect(states[3].kept).toBe(states[3].held);
    expectConsistentStates(states, history.firstOpenCard);
  });

  it('replays a full random game to the final hands and keeps every state consistent', () => {
    const played = playMoves(freshRound(), FULL_GAME_MOVES);
    const shown = applyShow(played, turnPlayerOf(played));
    const history = historyOf(shown);
    const states = replayRound(history);

    expect(states).toHaveLength(FULL_GAME_MOVES + 1);
    expectConsistentStates(states, history.firstOpenCard);
    const finalHands = replayedFinalHands(history);
    for (const player of history.players) {
      expect(sortedCodes(finalHands[player.seat])).toEqual(
        sortedCodes(expandCompactCards(player.finalHand ?? ''))
      );
    }
  });
});
