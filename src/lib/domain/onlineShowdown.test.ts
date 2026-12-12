import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import {
  buildShoe,
  PRINTED_JOKER_RANK,
  rankOf,
  type ShowdownCardCode,
} from '@/lib/cards/showdownCards';
import {
  applyPutDown,
  applyShow,
  canShow,
  classifyDiscard,
  dealHands,
  dealOrderFor,
  firstSeatForRound,
  IllegalTableActionError,
  phaseOf,
  pickOptions,
  roundScoresFromReveal,
  scoreShow,
  startRound,
  viewForPlayer,
  type PutDownMove,
  type ShowdownTable,
} from './onlineShowdown';

const A = 'player-a';
const B = 'player-b';
const C = 'player-c';
const SEATS = [A, B, C];

function seededRandomBelow(seed: number): RandomBelow {
  let state = seed >>> 0;
  return (exclusiveMax) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % exclusiveMax;
  };
}

const noRandomness: RandomBelow = () => {
  throw new Error('randomness was not expected here');
};

function numberedDeck(size: number): ShowdownCardCode[] {
  return Array.from({ length: size }, (_, index) => `card-${index + 1}`);
}

function tableWith(overrides: Partial<ShowdownTable>): ShowdownTable {
  return {
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats: SEATS,
    firstSeat: 0,
    shuffledDeck: [],
    jokerCard: 'X1.0',
    jokerRank: PRINTED_JOKER_RANK,
    hands: { [A]: [], [B]: [], [C]: [] },
    closedDeck: ['2C.0', '3C.0', '4C.0'],
    openPile: ['9S.0'],
    topSet: ['9S.0'],
    turnSeat: 0,
    seatAdvances: 0,
    lap: 1,
    moveCount: 0,
    reshuffles: 0,
    log: [],
    lapSnapshots: [],
    reveal: null,
    ...overrides,
  };
}

function put(
  table: ShowdownTable,
  playerId: string,
  move: PutDownMove,
  randomBelow = noRandomness
) {
  return applyPutDown(table, playerId, move, randomBelow);
}

function errorCodeOf(action: () => unknown): string | null {
  try {
    action();
    return null;
  } catch (err) {
    if (err instanceof IllegalTableActionError) return err.code;
    throw err;
  }
}

function allCards(table: ShowdownTable): ShowdownCardCode[] {
  return [
    table.jokerCard,
    ...Object.values(table.hands).flat(),
    ...table.closedDeck,
    ...table.openPile,
  ];
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('dealing', () => {
  it('deals 7 cards one at a time round-robin, then the open joker, then the first open card', () => {
    const deck = numberedDeck(54);
    const dealt = dealHands(deck, SEATS);
    expect(dealt.hands[A]).toEqual([
      'card-1',
      'card-4',
      'card-7',
      'card-10',
      'card-13',
      'card-16',
      'card-19',
    ]);
    expect(dealt.hands[B]).toEqual([
      'card-2',
      'card-5',
      'card-8',
      'card-11',
      'card-14',
      'card-17',
      'card-20',
    ]);
    expect(dealt.hands[C]).toEqual([
      'card-3',
      'card-6',
      'card-9',
      'card-12',
      'card-15',
      'card-18',
      'card-21',
    ]);
    expect(dealt.jokerCard).toBe('card-22');
    expect(dealt.firstOpenCard).toBe('card-23');
    expect(dealt.closedDeck).toEqual(deck.slice(23));
  });

  it('is a pure function of the shuffled order and the deal order', () => {
    const deck = numberedDeck(54);
    const snapshot = [...deck];
    expect(dealHands(deck, SEATS)).toEqual(dealHands(deck, SEATS));
    expect(deck).toEqual(snapshot);
  });

  it('refuses to deal when the shoe is too small', () => {
    const eightPlayers = Array.from({ length: 8 }, (_, index) => `p${index}`);
    expect(errorCodeOf(() => dealHands(buildShoe(1), eightPlayers))).toBe('NOT_ENOUGH_CARDS');
    expect(dealHands(buildShoe(2), eightPlayers).closedDeck).toHaveLength(108 - 58);
  });

  it('rotates the first player every round', () => {
    expect([1, 2, 3, 4, 5].map((round) => firstSeatForRound(round, 3))).toEqual([0, 1, 2, 0, 1]);
    expect(dealOrderFor(SEATS, 1)).toEqual([B, C, A]);
  });

  it('starts the round with the rotated first player, who is dealt the first card', () => {
    const table = startRound({
      round: 2,
      dealNumber: 4,
      decks: 1,
      seats: SEATS,
      shuffledDeck: buildShoe(1),
    });
    expect(table.seats[table.turnSeat]).toBe(B);
    expect(table.hands[B][0]).toBe(buildShoe(1)[0]);
    expect(table.hands[C][0]).toBe(buildShoe(1)[1]);
    expect(table.jokerCard).toBe(buildShoe(1)[21]);
    expect(table.openPile).toEqual([buildShoe(1)[22]]);
    expect(table.closedDeck).toHaveLength(54 - 23);
    expect(phaseOf(table)).toBe('playing');
  });

  it('uses printed jokers only when the open joker is a printed joker', () => {
    const shoe = buildShoe(1);
    const jokerFirst = [
      ...shoe.slice(0, 21),
      'X1.0',
      ...shoe.slice(21).filter((card) => card !== 'X1.0'),
    ];
    const table = startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: SEATS,
      shuffledDeck: jokerFirst,
    });
    expect(table.jokerRank).toBe(PRINTED_JOKER_RANK);
  });
});

describe('classifyDiscard', () => {
  it('accepts singles', () => {
    expect(classifyDiscard(['KH.0'])?.kind).toBe('single');
  });

  it('accepts J, Q or K three of a kind but not other ranks', () => {
    expect(classifyDiscard(['QS.0', 'QH.0', 'QD.0'])?.kind).toBe('three-of-a-kind');
    expect(classifyDiscard(['JS.0', 'JH.0', 'JS.1'])?.kind).toBe('three-of-a-kind');
    expect(classifyDiscard(['TS.0', 'TH.0', 'TD.0'])).toBeNull();
  });

  it('accepts three same-suit cards in a row and orders them with the top card last', () => {
    expect(classifyDiscard(['9D.0', '7D.0', '8D.0'])).toEqual({
      kind: 'sequence',
      cards: ['7D.0', '8D.0', '9D.0'],
    });
    expect(classifyDiscard(['3S.0', 'AS.0', '2S.0'])?.cards).toEqual(['AS.0', '2S.0', '3S.0']);
  });

  it('rejects broken, mixed-suit, wrapping and joker sequences', () => {
    expect(classifyDiscard(['7D.0', '8D.0', 'TD.0'])).toBeNull();
    expect(classifyDiscard(['7D.0', '8H.0', '9D.0'])).toBeNull();
    expect(classifyDiscard(['QS.0', 'KS.0', 'AS.0'])).toBeNull();
    expect(classifyDiscard(['7D.0', '8D.0', 'X1.0'])).toBeNull();
  });

  it('accepts an identical pair only for the same card from two decks', () => {
    expect(classifyDiscard(['9D.0', '9D.1'])?.kind).toBe('identical-pair');
    expect(classifyDiscard(['9D.0', '9H.0'])).toBeNull();
    expect(classifyDiscard(['X1.0', 'X2.0'])).toBeNull();
  });

  it('rejects duplicates, empty and oversized discards', () => {
    expect(classifyDiscard([])).toBeNull();
    expect(classifyDiscard(['9D.0', '9D.0'])).toBeNull();
    expect(classifyDiscard(['2S.0', '3S.0', '4S.0', '5S.0'])).toBeNull();
  });
});

describe('a turn', () => {
  it('puts down first, then picks the open card, and passes the turn', () => {
    const table = tableWith({
      hands: { [A]: ['KH.0', '2D.0'], [B]: ['5S.0'], [C]: ['6S.0'] },
      openPile: ['4S.0', '3S.0'],
    });
    const next = put(table, A, { discard: ['KH.0'], pick: 'open' });
    expect(next.hands[A]).toEqual(['2D.0', '3S.0']);
    expect(next.openPile).toEqual(['4S.0', 'KH.0']);
    expect(next.topSet).toEqual(['KH.0']);
    expect(next.seats[next.turnSeat]).toBe(B);
    expect(next.log.at(-1)?.pickedOpenCard).toBe('3S.0');
  });

  it('draws the top of the closed deck when asked', () => {
    const table = tableWith({ hands: { [A]: ['KH.0'], [B]: [], [C]: [] } });
    const next = put(table, A, { discard: ['KH.0'], pick: 'closed' });
    expect(next.hands[A]).toEqual(['2C.0']);
    expect(next.closedDeck).toEqual(['3C.0', '4C.0']);
  });

  it('rejects moves out of turn and cards that are not in hand', () => {
    const table = tableWith({ hands: { [A]: ['KH.0'], [B]: ['QH.0'], [C]: [] } });
    expect(errorCodeOf(() => put(table, B, { discard: ['QH.0'], pick: 'closed' }))).toBe(
      'NOT_YOUR_TURN'
    );
    expect(errorCodeOf(() => put(table, A, { discard: ['QH.0'], pick: 'closed' }))).toBe(
      'NOT_IN_HAND'
    );
    expect(errorCodeOf(() => put(table, A, { discard: ['KH.0'], pick: null }))).toBe(
      'PICK_REQUIRED'
    );
  });

  it('ends the turn without a pick when the put-down matches the open card', () => {
    const table = tableWith({ hands: { [A]: ['9H.0', '2D.0'], [B]: [], [C]: [] } });
    const next = put(table, A, { discard: ['9H.0'], pick: null });
    expect(next.hands[A]).toEqual(['2D.0']);
    expect(next.openPile).toEqual(['9S.0', '9H.0']);
    expect(next.seats[next.turnSeat]).toBe(B);
    expect(next.log.at(-1)?.matchedOpenCard).toBe(true);
    expect(next.log.at(-1)?.pick).toBeNull();
  });

  it('lets a matching player take the previous open card instead of ending the turn', () => {
    const table = tableWith({
      openPile: ['9S.0', '4S.0'],
      hands: { [A]: ['4H.0', '2D.0'], [B]: [], [C]: [] },
    });
    const next = put(table, A, { discard: ['4H.0'], pick: 'open' });
    expect(next.hands[A]).toEqual(['2D.0', '4S.0']);
    expect(next.openPile).toEqual(['9S.0', '4H.0']);
    expect(next.log.at(-1)?.matchedOpenCard).toBe(true);
    expect(next.log.at(-1)?.pickedOpenCard).toBe('4S.0');
    expect(next.seats[next.turnSeat]).toBe(B);
  });

  it('lets a matching player draw from the closed deck', () => {
    const table = tableWith({ hands: { [A]: ['9H.0'], [B]: [], [C]: [] } });
    const next = put(table, A, { discard: ['9H.0'], pick: 'closed' });
    expect(next.hands[A]).toEqual(['2C.0']);
    expect(next.closedDeck).toEqual(['3C.0', '4C.0']);
    expect(next.log.at(-1)?.matchedOpenCard).toBe(true);
    expect(next.log.at(-1)?.drawnCard).toBe('2C.0');
  });

  it('refuses to take the 7♥ from the open pile after a matching put-down', () => {
    const table = tableWith({
      openPile: ['9S.0', '7H.0'],
      hands: { [A]: ['7C.0', '2D.0'], [B]: [], [C]: [] },
    });
    expect(errorCodeOf(() => put(table, A, { discard: ['7C.0'], pick: 'open' }))).toBe(
      'OPEN_NOT_PICKABLE'
    );
    expect(put(table, A, { discard: ['7C.0'], pick: null }).hands[A]).toEqual(['2D.0']);
  });

  it('ends the turn on a sequence whose lowest card matches the open card', () => {
    const table = tableWith({
      openPile: ['7C.0'],
      hands: { [A]: ['7D.0', '8D.0', '9D.0'], [B]: [], [C]: [] },
    });
    const next = put(table, A, { discard: ['7D.0', '8D.0', '9D.0'], pick: null });
    expect(next.hands[A]).toEqual([]);
    expect(next.topSet).toEqual(['7D.0', '8D.0', '9D.0']);
    expect(next.log.at(-1)?.matchedOpenCard).toBe(true);
  });

  it('ends the turn on 8-9-10 when the open card is the 8', () => {
    const table = tableWith({
      openPile: ['8C.0'],
      hands: { [A]: ['8S.0', '9S.0', 'TS.0'], [B]: [], [C]: [] },
    });
    const next = put(table, A, { discard: ['8S.0', '9S.0', 'TS.0'], pick: null });
    expect(next.hands[A]).toEqual([]);
    expect(next.log.at(-1)?.matchedOpenCard).toBe(true);
    expect(next.seats[next.turnSeat]).toBe(B);
  });

  it('does not end the turn on 8-9-10 when the open card is the 9 or the 10', () => {
    for (const openCard of ['9C.0', 'TC.0']) {
      const table = tableWith({
        openPile: [openCard],
        hands: { [A]: ['8S.0', '9S.0', 'TS.0'], [B]: [], [C]: [] },
      });
      expect(
        errorCodeOf(() => put(table, A, { discard: ['8S.0', '9S.0', 'TS.0'], pick: null }))
      ).toBe('PICK_REQUIRED');
      const next = put(table, A, { discard: ['8S.0', '9S.0', 'TS.0'], pick: 'closed' });
      expect(next.log.at(-1)?.matchedOpenCard).toBe(false);
      expect(next.seats[next.turnSeat]).toBe(B);
    }
  });

  it('does not let the player after end the turn on 8-9-10 when the open card is a 9', () => {
    const table = tableWith({
      openPile: ['4S.0'],
      hands: { [A]: ['9H.0', '2D.0'], [B]: ['8S.0', '9S.0', 'TS.0'], [C]: [] },
    });
    const afterA = put(table, A, { discard: ['9H.0'], pick: 'closed' });
    expect(afterA.seats[afterA.turnSeat]).toBe(B);
    expect(
      errorCodeOf(() => put(afterA, B, { discard: ['8S.0', '9S.0', 'TS.0'], pick: null }))
    ).toBe('PICK_REQUIRED');
  });

  it('matches an ace-low sequence on its ace only', () => {
    const aceLow = ['AS.0', '2S.0', '3S.0'];
    const onAce = tableWith({ openPile: ['AC.0'], hands: { [A]: [...aceLow], [B]: [], [C]: [] } });
    expect(put(onAce, A, { discard: aceLow, pick: null }).log.at(-1)?.matchedOpenCard).toBe(true);
    const onTwo = tableWith({ openPile: ['2C.0'], hands: { [A]: [...aceLow], [B]: [], [C]: [] } });
    expect(errorCodeOf(() => put(onTwo, A, { discard: aceLow, pick: null }))).toBe('PICK_REQUIRED');
  });

  it('ends the turn on a three of a kind on any matching rank', () => {
    const table = tableWith({
      openPile: ['QC.0'],
      hands: { [A]: ['QS.0', 'QH.0', 'QD.0'], [B]: [], [C]: [] },
    });
    const next = put(table, A, { discard: ['QS.0', 'QH.0', 'QD.0'], pick: null });
    expect(next.hands[A]).toEqual([]);
    expect(next.log.at(-1)?.matchedOpenCard).toBe(true);
  });

  it('lets the next player pick only the top card of a set', () => {
    const table = tableWith({ hands: { [A]: ['AS.0', '2S.0', '3S.0'], [B]: ['KD.0'], [C]: [] } });
    const afterSet = put(table, A, { discard: ['3S.0', 'AS.0', '2S.0'], pick: 'closed' });
    const afterPick = put(afterSet, B, { discard: ['KD.0'], pick: 'open' });
    expect(afterPick.hands[B]).toEqual(['3S.0']);
  });

  it('lets jokers be picked up', () => {
    const table = tableWith({
      jokerRank: '5',
      openPile: ['5D.0'],
      hands: { [A]: ['KD.0'], [B]: [], [C]: [] },
    });
    expect(put(table, A, { discard: ['KD.0'], pick: 'open' }).hands[A]).toEqual(['5D.0']);
  });
});

describe('special cards', () => {
  it('J skips the next player', () => {
    const table = tableWith({ hands: { [A]: ['JH.0'], [B]: [], [C]: [] } });
    const next = put(table, A, { discard: ['JH.0'], pick: 'closed' });
    expect(next.seats[next.turnSeat]).toBe(C);
    expect(next.log.at(-1)?.skippedPlayerId).toBe(B);
  });

  it('three Js still skip only one player', () => {
    const table = tableWith({ hands: { [A]: ['JH.0', 'JS.0', 'JD.0'], [B]: [], [C]: [] } });
    const next = put(table, A, { discard: ['JH.0', 'JS.0', 'JD.0'], pick: 'closed' });
    expect(next.seats[next.turnSeat]).toBe(C);
  });

  it('a sequence follows its top card: 9 10 J skips, 10 J Q does not', () => {
    const skipping = tableWith({
      openPile: ['4S.0'],
      hands: { [A]: ['9C.0', 'TC.0', 'JC.0'], [B]: [], [C]: [] },
    });
    expect(put(skipping, A, { discard: ['9C.0', 'TC.0', 'JC.0'], pick: 'closed' }).turnSeat).toBe(
      2
    );
    const plain = tableWith({ hands: { [A]: ['TC.0', 'JC.0', 'QC.0'], [B]: [], [C]: [] } });
    expect(put(plain, A, { discard: ['TC.0', 'JC.0', 'QC.0'], pick: 'closed' }).turnSeat).toBe(1);
  });

  it('7♥ makes the next player take two from the closed deck and skips them', () => {
    const table = tableWith({ hands: { [A]: ['7H.0', 'KS.0'], [B]: ['AS.0'], [C]: [] } });
    const next = put(table, A, { discard: ['7H.0'], pick: 'closed' });
    expect(next.hands[A]).toEqual(['KS.0', '2C.0']);
    expect(next.hands[B]).toEqual(['AS.0', '3C.0', '4C.0']);
    expect(next.seats[next.turnSeat]).toBe(C);
    expect(next.log.at(-1)?.pickTwoPlayerId).toBe(B);
  });

  it('a pair of 7♥ still gives only two cards', () => {
    const table = tableWith({
      decks: 2,
      closedDeck: ['2C.0', '3C.0', '4C.0', '5C.0', '6C.0'],
      hands: { [A]: ['7H.0', '7H.1'], [B]: [], [C]: [] },
    });
    const next = put(table, A, { discard: ['7H.0', '7H.1'], pick: 'closed' });
    expect(next.hands[B]).toHaveLength(2);
  });

  it('a sequence topped by 7♥ acts like 7♥, one with 7♥ inside does not', () => {
    const topped = tableWith({
      closedDeck: ['2C.0', '3C.0', '4C.0', '5C.0'],
      hands: { [A]: ['5H.0', '6H.0', '7H.0'], [B]: [], [C]: [] },
    });
    expect(
      put(topped, A, { discard: ['5H.0', '6H.0', '7H.0'], pick: 'closed' }).hands[B]
    ).toHaveLength(2);
    const inside = tableWith({ hands: { [A]: ['6H.0', '7H.0', '8H.0'], [B]: [], [C]: [] } });
    const next = put(inside, A, { discard: ['6H.0', '7H.0', '8H.0'], pick: 'closed' });
    expect(next.hands[B]).toHaveLength(0);
    expect(next.seats[next.turnSeat]).toBe(B);
  });

  it('7♥ can never be picked up from the open pile, but can be matched', () => {
    const table = tableWith({
      openPile: ['7H.0'],
      hands: { [A]: ['KS.0', '7C.0'], [B]: [], [C]: [] },
    });
    expect(pickOptions(table).open).toBe(false);
    expect(errorCodeOf(() => put(table, A, { discard: ['KS.0'], pick: 'open' }))).toBe(
      'OPEN_NOT_PICKABLE'
    );
    expect(put(table, A, { discard: ['7C.0'], pick: null }).hands[A]).toEqual(['KS.0']);
  });
});

describe('closed deck running out', () => {
  it('keeps the top open card and shuffles the rest of the pile into a new closed deck', () => {
    const table = tableWith({
      closedDeck: [],
      openPile: ['2D.0', '3D.0', '4D.0', '5S.0'],
      hands: { [A]: ['KH.0'], [B]: [], [C]: [] },
    });
    const next = put(table, A, { discard: ['KH.0'], pick: 'closed' }, seededRandomBelow(7));
    expect(next.openPile).toEqual(['5S.0', 'KH.0']);
    expect(next.hands[A]).toHaveLength(1);
    expect([...next.hands[A], ...next.closedDeck].sort()).toEqual(['2D.0', '3D.0', '4D.0']);
    expect(next.reshuffles).toBe(1);
    expect(next.log.at(-1)?.reshuffled).toBe(true);
  });

  it('refuses a closed draw when there is nothing left to shuffle', () => {
    const table = tableWith({
      closedDeck: [],
      openPile: ['5S.0'],
      hands: { [A]: ['KH.0'], [B]: [], [C]: [] },
    });
    expect(errorCodeOf(() => put(table, A, { discard: ['KH.0'], pick: 'closed' }))).toBe(
      'DECK_EMPTY'
    );
    expect(put(table, A, { discard: ['KH.0'], pick: 'open' }).hands[A]).toEqual(['5S.0']);
  });
});

describe('laps', () => {
  it('counts a full rotation as one lap and snapshots hand totals at each lap boundary', () => {
    let table = tableWith({
      closedDeck: buildShoe(1).filter((card) => card.endsWith('C.0')),
      hands: { [A]: ['KH.0'], [B]: ['QH.0'], [C]: ['8H.0'] },
    });
    table = put(table, A, { discard: ['KH.0'], pick: 'closed' });
    table = put(table, B, { discard: ['QH.0'], pick: 'closed' });
    expect(table.lap).toBe(1);
    table = put(table, C, { discard: ['8H.0'], pick: 'closed' });
    expect(table.lap).toBe(2);
    expect(table.lapSnapshots).toHaveLength(1);
    expect(table.lapSnapshots[0].lap).toBe(1);
    expect(Object.keys(table.lapSnapshots[0].handTotals).sort()).toEqual([A, B, C].sort());
  });

  it('counts a skipped seat towards the lap', () => {
    const table = tableWith({
      turnSeat: 2,
      seatAdvances: 2,
      hands: { [A]: [], [B]: [], [C]: ['JH.0'] },
    });
    const next = put(table, C, { discard: ['JH.0'], pick: 'closed' });
    expect(next.lap).toBe(2);
    expect(next.seats[next.turnSeat]).toBe(B);
  });
});

describe('show', () => {
  it('is only possible on your own turn', () => {
    const table = tableWith({ hands: { [A]: ['AS.0'], [B]: ['KS.0'], [C]: ['QS.0'] } });
    expect(canShow(table, A)).toBe(true);
    expect(canShow(table, B)).toBe(false);
    expect(errorCodeOf(() => applyShow(table, B))).toBe('NOT_YOUR_TURN');
  });

  it('scores a correct show 0 for the caller and card totals for everyone else', () => {
    const table = tableWith({ hands: { [A]: ['AS.0', '2S.0'], [B]: ['KS.0'], [C]: ['4S.0'] } });
    const revealed = applyShow(table, A);
    expect(revealed.reveal).toMatchObject({
      showerId: A,
      correct: true,
      scores: { [A]: 0, [B]: 10, [C]: 4 },
    });
    expect(phaseOf(revealed)).toBe('revealed');
    expect(roundScoresFromReveal(SEATS, revealed.reveal!)).toEqual([
      { playerId: A, value: 0 },
      { playerId: B, value: 10 },
      { playerId: C, value: 4 },
    ]);
  });

  it('adds 50 to a wrong show, and a tie counts against the caller', () => {
    expect(scoreShow({ harsh: 8, vinay: 8 }, 'harsh')).toEqual({
      correct: false,
      scores: { harsh: 58, vinay: 8 },
    });
    expect(scoreShow({ harsh: 0, vinay: 0 }, 'harsh').scores.harsh).toBe(50);
    const table = tableWith({ hands: { [A]: ['9S.0'], [B]: ['2S.0'], [C]: ['KS.0'] } });
    const revealed = applyShow(table, A);
    expect(roundScoresFromReveal(SEATS, revealed.reveal!)[0]).toEqual({
      playerId: A,
      value: 59,
      wrongShow: true,
    });
  });

  it('blocks further moves once the round is revealed', () => {
    const table = applyShow(
      tableWith({ hands: { [A]: ['AS.0'], [B]: ['KS.0'], [C]: ['QS.0'] } }),
      A
    );
    expect(errorCodeOf(() => applyShow(table, A))).toBe('ROUND_OVER');
    expect(canShow(table, A)).toBe(false);
  });
});

describe('viewForPlayer', () => {
  it('shows only the viewer hand and public table info', () => {
    const table = startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: SEATS,
      shuffledDeck: buildShoe(1),
    });
    const view = viewForPlayer({ version: 3, table }, A);
    const serialized = JSON.stringify(view);
    for (const card of [...table.hands[B], ...table.hands[C], ...table.closedDeck]) {
      expect(serialized).not.toContain(`"${card}"`);
    }
    expect(view.table?.myHand).toEqual(table.hands[A]);
    expect(view.table?.seats).toEqual(SEATS.map((playerId) => ({ playerId, cardCount: 7 })));
    expect(view.table?.closedCount).toBe(31);
    expect(serialized).not.toContain('shuffledDeck');
  });

  it('hides a closed draw from everyone in the last event', () => {
    const table = put(tableWith({ hands: { [A]: ['KH.0'], [B]: [], [C]: [] } }), A, {
      discard: ['KH.0'],
      pick: 'closed',
    });
    const view = viewForPlayer({ version: 1, table }, B);
    expect(JSON.stringify(view)).not.toContain('2C.0');
    expect(view.table?.lastEvent).toMatchObject({
      playerId: A,
      pick: 'closed',
      penaltyCardCount: 0,
    });
  });

  it('gives spectators no hand and reports idle without a table', () => {
    const table = startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: SEATS,
      shuffledDeck: buildShoe(1),
    });
    expect(viewForPlayer({ version: 1, table }, 'spectator').table?.myHand).toBeNull();
    expect(viewForPlayer({ version: 0, table: null }, A)).toEqual({
      version: 0,
      phase: 'idle',
      roundRecorded: false,
      table: null,
    });
  });
});

describe('a long random game', () => {
  function randomLegalMove(table: ShowdownTable, randomBelow: RandomBelow): PutDownMove {
    const playerId = table.seats[table.turnSeat];
    const hand = table.hands[playerId];
    const card = hand[randomBelow(hand.length)];
    const options = pickOptions(table);
    const openCard = table.openPile[table.openPile.length - 1];
    if (rankOf(openCard) === rankOf(card)) return { discard: [card], pick: null };
    if (options.open && randomBelow(2) === 0) return { discard: [card], pick: 'open' };
    if (options.closed) return { discard: [card], pick: 'closed' };
    if (options.open) return { discard: [card], pick: 'open' };
    return { discard: [card], pick: null };
  }

  it('conserves every card and never duplicates one, without touching Math.random', () => {
    const mathRandom = vi.spyOn(Math, 'random');
    const randomBelow = seededRandomBelow(2024);
    const shoe = buildShoe(1);
    let table = startRound({ round: 1, dealNumber: 1, decks: 1, seats: SEATS, shuffledDeck: shoe });
    for (let move = 0; move < 400; move += 1) {
      const playerId = table.seats[table.turnSeat];
      if (table.hands[playerId].length === 0) break;
      table = applyPutDown(table, playerId, randomLegalMove(table, randomBelow), randomBelow);
      const cards = allCards(table);
      expect(cards).toHaveLength(shoe.length);
      expect(new Set(cards).size).toBe(shoe.length);
    }
    expect(table.moveCount).toBeGreaterThan(50);
    expect(mathRandom).not.toHaveBeenCalled();
  });
});
