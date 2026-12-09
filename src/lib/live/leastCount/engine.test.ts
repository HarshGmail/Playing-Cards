import { describe, expect, it } from 'vitest';
import { handPoints } from '@/lib/cards/card';
import type { ShowdownCardCode } from '@/lib/cards/showdownCards';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { IllegalLiveActionError } from '../engine';
import { startLeastCountRound } from './deal';
import { leastCountEngine } from './engine';
import type { LeastCountMove } from './moves';
import { cardOf, pureRunsIn, shoeFor } from './rules';
import type { LeastCountTable } from './table';

const PLAYERS = ['alice', 'bob', 'carol'];
const RUN_HEARTS = ['5H.0', '6H.0', '7H.0', '8H.0'];
const NO_RUN_HAND = [
  'AC.0',
  '2D.0',
  '4C.0',
  '6D.0',
  '8H.1',
  '9S.0',
  'JH.0',
  'QC.0',
  'KD.0',
  '3H.0',
  '5C.0',
  '7S.0',
  'TD.1',
];
const NINE_CARD_SHOW = ['2S.0', '3S.0', '4S.0', '9H.0', '9C.0', '9D.0', 'JD.0', 'QD.0', 'TS.0'];

function seededRandom(seed: number): RandomBelow {
  let state = seed;
  return (exclusiveMax) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % exclusiveMax;
  };
}

function startTable(seats: string[] = PLAYERS, round = 1): LeastCountTable {
  return startLeastCountRound({
    round,
    dealNumber: 1,
    decks: 2,
    seats,
    randomBelow: seededRandom(round),
  });
}

function errorCodeOf(action: () => unknown): string | null {
  try {
    action();
    return null;
  } catch (err) {
    return err instanceof IllegalLiveActionError ? err.code : null;
  }
}

function play(table: LeastCountTable, playerId: string, move: LeastCountMove): LeastCountTable {
  return leastCountEngine.applyAction(table, playerId, move, seededRandom(table.moveCount + 3));
}

function cardsInPlay(table: LeastCountTable): ShowdownCardCode[] {
  return [
    ...Object.values(table.hands).flat(),
    ...Object.values(table.laidRuns).flat(),
    ...table.closedDeck,
    ...table.openPile,
    table.tiplu,
  ];
}

function withState(table: LeastCountTable, updates: Partial<LeastCountTable>): LeastCountTable {
  return { ...table, ...updates };
}

function tableWithHand(hand: ShowdownCardCode[], seats: string[] = PLAYERS): LeastCountTable {
  const base = startTable(seats);
  return withState(base, {
    stage: 'discard',
    turnSeat: 0,
    hands: { ...base.hands, [seats[0]]: hand },
  });
}

function tableWithRunInHand(): LeastCountTable {
  return tableWithHand([
    ...RUN_HEARTS,
    '2S.0',
    '3S.0',
    '4S.0',
    '9H.0',
    '9C.0',
    '9D.0',
    'JD.0',
    'QD.0',
    'AC.0',
    'KC.0',
  ]);
}

function tableReadyToShow(): LeastCountTable {
  const base = startTable(['alice', 'bob']);
  return withState(base, {
    tipluRank: 'T',
    tipluSeenBy: ['alice'],
    laidRuns: { alice: ['AD.0', '2D.0', '3D.0', '4D.0'] },
    hands: { ...base.hands, alice: NINE_CARD_SHOW },
    turnSeat: 0,
    stage: 'draw',
  });
}

describe('deal', () => {
  it('deals thirteen cards to every seat, one open card and a hidden tiplu', () => {
    const table = startTable();
    for (const playerId of PLAYERS) expect(table.hands[playerId]).toHaveLength(13);
    expect(table.openPile).toHaveLength(1);
    expect(table.closedDeck).toHaveLength(104 - 13 * PLAYERS.length - 2);
    expect(new Set(cardsInPlay(table)).size).toBe(104);
  });

  it('is built from two full decks with the printed jokers removed', () => {
    const shoe = shoeFor();
    expect(shoe).toHaveLength(104);
    expect(new Set(shoe).size).toBe(104);
    expect(shoe.some((code) => code.startsWith('X'))).toBe(false);
  });

  it('keeps the tiplu out of every hand and pile', () => {
    const table = startTable();
    const visible = [...Object.values(table.hands).flat(), ...table.openPile, ...table.closedDeck];
    expect(visible).not.toContain(table.tiplu);
  });

  it('rotates the first player each round', () => {
    expect(startTable(PLAYERS, 1).turnSeat).toBe(0);
    expect(startTable(PLAYERS, 2).turnSeat).toBe(1);
    expect(startTable(PLAYERS, 3).turnSeat).toBe(2);
    expect(startTable(PLAYERS, 4).turnSeat).toBe(0);
  });

  it('refuses seat counts outside two to four players', () => {
    expect(errorCodeOf(() => startTable(['alice']))).toBe('NOT_ENOUGH_PLAYERS');
    expect(errorCodeOf(() => startTable(['a', 'b', 'c', 'd', 'e']))).toBe('TOO_MANY_PLAYERS');
  });
});

describe('a turn', () => {
  it('is one draw then one discard', () => {
    const drawTurn = withState(tableWithHand(NO_RUN_HAND), { stage: 'draw', openPile: ['QS.1'] });
    let table = play(drawTurn, 'alice', { type: 'draw', from: 'open' });
    expect(table.stage).toBe('discard');
    expect(errorCodeOf(() => play(table, 'alice', { type: 'draw', from: 'closed' }))).toBe(
      'ALREADY_DRAWN'
    );
    const discard = table.hands.alice[0];
    table = play(table, 'alice', { type: 'discard', card: discard });
    expect(table.turnSeat).toBe(1);
    expect(table.stage).toBe('draw');
    expect(table.hands.alice).toHaveLength(13);
    expect(table.openPile[table.openPile.length - 1]).toBe(discard);
  });

  it('refuses a discard before the draw', () => {
    const table = startTable();
    expect(
      errorCodeOf(() => play(table, 'alice', { type: 'discard', card: table.hands.alice[0] }))
    ).toBe('DRAW_FIRST');
  });

  it('refuses a move from a player whose turn it is not', () => {
    expect(errorCodeOf(() => play(startTable(), 'bob', { type: 'draw', from: 'open' }))).toBe(
      'NOT_YOUR_TURN'
    );
  });

  it('shows an open-pile draw publicly and hides a closed-deck draw', () => {
    const table = startTable();
    const openTop = table.openPile[0];
    const afterOpen = play(table, 'alice', { type: 'draw', from: 'open' });
    expect(afterOpen.lastEvent).toMatchObject({
      kind: 'draw',
      drawnFrom: 'open',
      pickedOpenCard: openTop,
    });

    const afterClosed = play(table, 'alice', { type: 'draw', from: 'closed' });
    const drawn = afterClosed.hands.alice[afterClosed.hands.alice.length - 1];
    expect(afterClosed.lastEvent).toMatchObject({
      kind: 'draw',
      drawnFrom: 'closed',
      pickedOpenCard: null,
    });
    expect(JSON.stringify(afterClosed.lastEvent)).not.toContain(drawn);
  });

  it('reshuffles the open pile under the top card when the closed deck runs out', () => {
    const base = startTable();
    const pileCards = base.closedDeck.slice(0, 4);
    const table = withState(base, { closedDeck: [], openPile: pileCards });
    const next = play(table, 'alice', { type: 'draw', from: 'closed' });
    expect(next.reshuffles).toBe(1);
    expect(next.openPile).toEqual([pileCards[pileCards.length - 1]]);
    expect(next.lastEvent?.reshuffled).toBe(true);
    expect(cardsInPlay(next)).toHaveLength(cardsInPlay(table).length);
    expect(new Set(cardsInPlay(next)).size).toBe(cardsInPlay(next).length);
  });
});

describe('laying a pure sequence', () => {
  it('lays four consecutive cards of one suit after the draw', () => {
    const next = play(tableWithRunInHand(), 'alice', { type: 'lay-run', cards: RUN_HEARTS });
    expect(next.laidRuns.alice).toEqual(RUN_HEARTS);
    expect(next.hands.alice).toHaveLength(10);
    expect(next.lastEvent).toMatchObject({ kind: 'lay', laidRun: RUN_HEARTS });
  });

  it('refuses a run before the draw', () => {
    const table = withState(tableWithRunInHand(), { stage: 'draw' });
    expect(errorCodeOf(() => play(table, 'alice', { type: 'lay-run', cards: RUN_HEARTS }))).toBe(
      'DRAW_FIRST'
    );
  });

  it('refuses four cards that are not a pure sequence', () => {
    const mixedSuit = ['5H.0', '6H.0', '7H.0', '8S.0'];
    const wrapsAroundAce = ['QC.0', 'KC.0', 'AC.0', '2C.0'];
    const duplicate = ['5H.0', '6H.0', '6H.1', '7H.0'];
    for (const cards of [mixedSuit, wrapsAroundAce, duplicate]) {
      expect(
        errorCodeOf(() => play(tableWithHand(cards), 'alice', { type: 'lay-run', cards }))
      ).toBe('NOT_A_PURE_RUN');
    }
  });

  it('refuses a run containing a card not in hand', () => {
    const table = tableWithRunInHand();
    expect(
      errorCodeOf(() =>
        play(table, 'alice', { type: 'lay-run', cards: ['5H.1', '6H.0', '7H.0', '8H.0'] })
      )
    ).toBe('CARD_NOT_IN_HAND');
  });

  it('allows only one laid run per round', () => {
    const laid = play(tableWithRunInHand(), 'alice', { type: 'lay-run', cards: RUN_HEARTS });
    const nextTurnDiscarding = withState(laid, { stage: 'discard' });
    expect(
      errorCodeOf(() =>
        play(nextTurnDiscarding, 'alice', {
          type: 'lay-run',
          cards: ['2S.0', '3S.0', '4S.0', '5S.0'],
        })
      )
    ).toBe('RUN_ALREADY_LAID');
  });

  it('makes the layer lay a held pure sequence before discarding', () => {
    const table = tableWithRunInHand();
    expect(errorCodeOf(() => play(table, 'alice', { type: 'discard', card: 'AC.0' }))).toBe(
      'LAY_RUN_FIRST'
    );
    expect(leastCountEngine.viewForPlayer(table, 'alice')).toMatchObject({
      canDiscard: false,
      canLayRun: true,
    });
    const laid = play(table, 'alice', { type: 'lay-run', cards: RUN_HEARTS });
    expect(leastCountEngine.viewForPlayer(laid, 'alice')).toMatchObject({
      canDiscard: true,
      canLayRun: false,
    });
  });

  it('keeps the tiplu hidden from the layer until the layer discards', () => {
    const laid = play(tableWithRunInHand(), 'alice', { type: 'lay-run', cards: RUN_HEARTS });
    expect(leastCountEngine.viewForPlayer(laid, 'alice')).toMatchObject({
      tipluCard: null,
      wildRank: null,
    });

    const discarded = play(laid, 'alice', { type: 'discard', card: 'AC.0' });
    expect(discarded.tipluSeenBy).toEqual(['alice']);
    expect(discarded.lastEvent?.revealedTiplu).toBe(true);
    expect(leastCountEngine.viewForPlayer(discarded, 'alice')).toMatchObject({
      tipluCard: discarded.tiplu,
      wildRank: discarded.tipluRank,
    });
  });

  it('never shows the tiplu to other seats or spectators before the round ends', () => {
    const discarded = play(
      play(tableWithRunInHand(), 'alice', { type: 'lay-run', cards: RUN_HEARTS }),
      'alice',
      { type: 'discard', card: 'AC.0' }
    );
    for (const viewer of ['bob', 'carol', null]) {
      expect(leastCountEngine.viewForPlayer(discarded, viewer)).toMatchObject({
        tipluCard: null,
        wildRank: null,
      });
    }
  });
});

describe('showing', () => {
  it('needs a laid pure sequence', () => {
    const table = withState(startTable(['alice', 'bob']), { turnSeat: 0 });
    expect(errorCodeOf(() => play(table, 'alice', { type: 'show' }))).toBe('NO_PURE_RUN');
  });

  it('is only called before the draw', () => {
    const table = withState(tableReadyToShow(), { stage: 'discard' });
    expect(errorCodeOf(() => play(table, 'alice', { type: 'show' }))).toBe('SHOW_AFTER_DRAW');
  });

  it('is refused when the nine cards do not form three groups with a sequence', () => {
    const base = tableReadyToShow();
    const broken = withState(base, {
      hands: {
        ...base.hands,
        alice: ['2S.0', '5C.0', '9C.0', '9H.0', '9D.0', 'JD.0', 'QD.0', 'TS.0', 'KH.0'],
      },
    });
    expect(errorCodeOf(() => play(broken, 'alice', { type: 'show' }))).toBe('NOT_A_VALID_SHOW');
  });

  it('ends the round with the shower on zero and each other seat scored by its hand', () => {
    const table = tableReadyToShow();
    const shown = play(table, 'alice', { type: 'show' });
    expect(leastCountEngine.isRoundOver(shown)).toBe(true);
    expect(leastCountEngine.roundScores(shown)).toEqual({
      enteredBy: 'alice',
      entries: [
        { playerId: 'alice', value: 0 },
        { playerId: 'bob', value: handPoints(table.hands.bob.map(cardOf)) },
      ],
    });
  });

  it('refuses every move once the round is over', () => {
    const shown = play(tableReadyToShow(), 'alice', { type: 'show' });
    expect(errorCodeOf(() => play(shown, 'alice', { type: 'draw', from: 'open' }))).toBe(
      'ROUND_OVER'
    );
  });
});

describe('round scores', () => {
  it('is null while the round is live', () => {
    expect(leastCountEngine.roundScores(startTable())).toBeNull();
    expect(leastCountEngine.isRoundOver(startTable())).toBe(false);
  });
});

describe('view privacy', () => {
  it('gives a seated player their own hand and nothing of anyone else', () => {
    const table = startTable();
    const view = leastCountEngine.viewForPlayer(table, 'alice');
    expect(view.myHand).toEqual(table.hands.alice);
    const json = JSON.stringify(view);
    for (const other of ['bob', 'carol']) {
      for (const code of table.hands[other]) expect(json).not.toContain(`"${code}"`);
    }
    for (const code of table.closedDeck) expect(json).not.toContain(`"${code}"`);
    expect(json).not.toContain(`"${table.tiplu}"`);
  });

  it('gives a spectator no hand and no move flags', () => {
    const view = leastCountEngine.viewForPlayer(startTable(), null);
    expect(view).toMatchObject({
      myHand: null,
      canPickOpen: false,
      canDrawClosed: false,
      canLayRun: false,
      canDiscard: false,
      canShow: false,
    });
  });

  it('flags moves only on the viewer’s own turn', () => {
    const view = leastCountEngine.viewForPlayer(startTable(), 'bob');
    expect(view).toMatchObject({ canPickOpen: false, canDiscard: false, turnPlayerId: 'alice' });
  });
});

describe('the move schema', () => {
  it('rejects a run that is not four cards', () => {
    expect(
      leastCountEngine.actionSchema.safeParse({ type: 'lay-run', cards: ['5H.0'] }).success
    ).toBe(false);
  });

  it('accepts the four move kinds', () => {
    const moves: unknown[] = [
      { type: 'draw', from: 'open' },
      { type: 'lay-run', cards: RUN_HEARTS },
      { type: 'discard', card: 'AC.0' },
      { type: 'show' },
    ];
    for (const move of moves)
      expect(leastCountEngine.actionSchema.safeParse(move).success).toBe(true);
  });
});

function legalMovesFor(table: LeastCountTable, playerId: string): LeastCountMove[] {
  const view = leastCountEngine.viewForPlayer(table, playerId);
  const moves: LeastCountMove[] = [];
  if (view.canPickOpen) moves.push({ type: 'draw', from: 'open' });
  if (view.canDrawClosed) moves.push({ type: 'draw', from: 'closed' });
  if (view.canShow) moves.push({ type: 'show' });
  if (view.canLayRun && view.myHand) {
    moves.push(...pureRunsIn(view.myHand).map((cards) => ({ type: 'lay-run' as const, cards })));
  }
  if (view.canDiscard && view.myHand) {
    for (const card of view.myHand) moves.push({ type: 'discard', card });
  }
  return moves;
}

describe('random play', () => {
  it('keeps all 104 cards in play through 300 random moves and never breaks a rule', () => {
    const random = seededRandom(7);
    let table = startTable();
    let roundsEnded = 0;
    let runsLaid = 0;
    for (let step = 0; step < 300; step += 1) {
      const playerId = table.seats[table.turnSeat];
      const moves = legalMovesFor(table, playerId);
      const showMoves = moves.filter((move) => move.type === 'show');
      const layMoves = moves.filter((move) => move.type === 'lay-run');
      const choices =
        showMoves.length > 0 && random(2) === 0
          ? showMoves
          : layMoves.length > 0 && random(2) === 0
            ? layMoves
            : moves;
      expect(choices.length).toBeGreaterThan(0);
      const move = choices[random(choices.length)];
      if (move.type === 'lay-run') runsLaid += 1;
      table = leastCountEngine.applyAction(table, playerId, move, random);
      const inPlay = cardsInPlay(table);
      expect(inPlay).toHaveLength(104);
      expect(new Set(inPlay).size).toBe(104);
      if (table.reveal) {
        roundsEnded += 1;
        expect(leastCountEngine.roundScores(table)?.entries).toHaveLength(PLAYERS.length);
        table = startLeastCountRound({
          round: table.round + 1,
          dealNumber: table.dealNumber + 1,
          decks: 2,
          seats: PLAYERS,
          randomBelow: random,
        });
      }
    }
    expect(runsLaid).toBeGreaterThan(0);
    expect(roundsEnded + runsLaid).toBeGreaterThan(0);
  });
});
