import { describe, expect, it } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { IllegalLiveActionError } from '../../engine';
import { UNO_COLOURS, parseUnoCard, type UnoColour } from '../core/cards';
import type { UnoAction, UnoEffect } from '../core/types';
import { applyNoMercyAction } from './actions';
import { buildNoMercyDeck } from './deck';
import { unoNoMercyEngine } from './engine';
import { drawNoMercyCard } from './piles';
import { startNoMercyRound } from './start';
import type { NoMercyTable } from './types';
import { viewForNoMercyPlayer } from './view';

const ALICE = 'alice';
const BOB = 'bob';
const CAROL = 'carol';
const TWO = [ALICE, BOB];
const THREE = [ALICE, BOB, CAROL];
const FULL_DECK_SIZE = 168;
const ELIMINATION_HANDS = 25;

const zeroRandom: RandomBelow = () => 0;

function seededRandomBelow(seed: number): RandomBelow {
  let state = seed >>> 0;
  return (exclusiveMax) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    const unit = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    return Math.floor(unit * exclusiveMax);
  };
}

const FILLER_PILE = ['Y1', 'Y3', 'Y5', 'Y7', 'Y9', 'G2', 'G4', 'G6', 'G8', 'B2', 'B4', 'B6'];

function makeTable(hands: Record<string, string[]>, overrides: Partial<NoMercyTable> = {}): NoMercyTable {
  return {
    round: 1,
    dealNumber: 1,
    seats: Object.keys(hands),
    hands,
    drawPile: [...FILLER_PILE],
    discardPile: ['R5'],
    activeColour: 'red',
    direction: 1,
    turnSeat: 0,
    colourChoice: null,
    penalty: null,
    drawn: null,
    unoCalled: [],
    caughtWindow: null,
    winnerId: null,
    moveCount: 0,
    lastEvent: null,
    eliminated: {},
    setAside: [],
    ...overrides,
  };
}

function apply(table: NoMercyTable, playerId: string, action: UnoAction, randomBelow = zeroRandom) {
  return applyNoMercyAction(table, playerId, action, randomBelow);
}

function expectIllegal(run: () => unknown, code: string) {
  let thrown: unknown = null;
  try {
    run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(IllegalLiveActionError);
  expect((thrown as IllegalLiveActionError).code).toBe(code);
}

function effectsOf(table: NoMercyTable): UnoEffect[] {
  return table.lastEvent?.effects ?? [];
}

function handSizes(table: NoMercyTable): Record<string, number> {
  return Object.fromEntries(table.seats.map((playerId) => [playerId, table.hands[playerId].length]));
}

function allCardsOf(table: NoMercyTable): string[] {
  return [
    ...Object.values(table.hands).flat(),
    ...table.drawPile,
    ...table.discardPile,
    ...table.setAside,
  ];
}

function sortedCopy(codes: string[]): string[] {
  return [...codes].sort();
}

describe('startNoMercyRound', () => {
  it('deals seven cards each and opens on the first number card', () => {
    const deck = buildNoMercyDeck();
    const table = startNoMercyRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: TWO,
      randomBelow: seededRandomBelow(7),
    });
    expect(handSizes(table)).toEqual({ [ALICE]: 7, [BOB]: 7 });
    expect(parseUnoCard(table.discardPile[0])?.kind).toBe('number');
    expect(sortedCopy(allCardsOf(table))).toEqual(sortedCopy(deck));
  });

  it('sends action cards turned up first to the bottom of the draw pile', () => {
    const scripted = [
      ...Array.from({ length: 14 }, (_, index) => (index % 2 === 0 ? 'Y1' : 'Y2')),
      'BS',
      'R4',
      'G6',
    ];
    const table = startNoMercyRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: TWO,
      randomBelow: zeroRandom,
      deckOrder: scripted,
    });
    expect(table.discardPile).toEqual(['R4']);
    expect(table.drawPile.at(-1)).toBe('BS');
    expect(table.drawPile[0]).toBe('G6');
    expect(table.activeColour).toBe('red');
  });
});

describe('draw cards and stacking', () => {
  it('sends a Draw Two penalty to the next player, who must take it', () => {
    const table = makeTable(
      { [ALICE]: ['BD', 'Y1'], [BOB]: ['G1', 'G2'] },
      { discardPile: ['B5'], activeColour: 'blue' }
    );
    const next = apply(table, ALICE, { type: 'play', card: 'BD' });
    expect(next.penalty).toMatchObject({ targetId: BOB, playedById: ALICE, amount: 2, source: 'draw-two' });
    expect(next.turnSeat).toBe(1);
    expect(effectsOf(next)).toContain('draw-two');

    const taken = apply(next, BOB, { type: 'draw' });
    expect(handSizes(taken)).toEqual({ [ALICE]: 1, [BOB]: 4 });
    expect(taken.penalty).toBeNull();
    expect(taken.turnSeat).toBe(0);
  });

  it('lets the target stack an equal or higher Draw card of any colour and adds up the penalty', () => {
    const penalised = makeTable(
      { [ALICE]: ['W6', 'Y1'], [BOB]: ['YF', 'R2', 'W10'] },
      {
        penalty: {
          targetId: BOB,
          playedById: ALICE,
          amount: 2,
          source: 'draw-two',
          challengeColour: null,
          challengeable: false,
          stackable: true,
        },
        turnSeat: 1,
        discardPile: ['BD'],
        activeColour: 'blue',
      }
    );
    const stacked = apply(penalised, BOB, { type: 'play', card: 'YF' });
    expect(stacked.penalty).toMatchObject({ targetId: ALICE, amount: 6, source: 'draw-four' });
    expect(effectsOf(stacked)).toContain('stacked');

    const restacked = apply(stacked, ALICE, { type: 'play', card: 'W6', colour: 'green' });
    expect(restacked.penalty).toMatchObject({ targetId: BOB, amount: 12, source: 'wild-draw-six' });
    expect(restacked.turnSeat).toBe(1);
  });

  it('refuses a stack lower than the last Draw card and any non-Draw card', () => {
    const penalised = makeTable(
      { [ALICE]: ['BD', 'Y1'], [BOB]: ['R2', 'W10'] },
      {
        penalty: {
          targetId: BOB,
          playedById: ALICE,
          amount: 4,
          source: 'draw-four',
          challengeColour: null,
          challengeable: false,
          stackable: true,
        },
        turnSeat: 1,
        discardPile: ['YF'],
        activeColour: 'yellow',
      }
    );
    expectIllegal(() => apply(penalised, BOB, { type: 'play', card: 'R2' }), 'MUST_TAKE_PENALTY');
    const withTen = apply(penalised, BOB, { type: 'play', card: 'W10', colour: 'blue' });
    expect(withTen.penalty?.amount).toBe(14);
  });

  it('draws until a playable card and then makes the player play it', () => {
    const table = makeTable(
      { [ALICE]: ['G9', 'B2'], [BOB]: ['Y1', 'Y2'] },
      { drawPile: ['G1', 'Y2', 'R8', 'B9'] }
    );
    const drawn = apply(table, ALICE, { type: 'draw' });
    expect(drawn.drawn).toEqual({ playerId: ALICE, code: 'R8' });
    expect(drawn.turnSeat).toBe(0);
    expect(drawn.hands[ALICE]).toEqual(['G9', 'B2', 'G1', 'Y2', 'R8']);
    expect(effectsOf(drawn)).toContain('drew-playable');
    expectIllegal(() => apply(drawn, ALICE, { type: 'play', card: 'G9' }), 'DRAWN_CARD_ONLY');
    expectIllegal(() => apply(drawn, ALICE, { type: 'draw' }), 'ALREADY_DRAWN');

    const played = apply(drawn, ALICE, { type: 'play', card: 'R8' });
    expect(played.turnSeat).toBe(1);
  });

  it('refuses to draw while holding a playable card', () => {
    const table = makeTable({ [ALICE]: ['R9', 'G2'], [BOB]: ['Y1', 'Y2'] });
    expectIllegal(() => apply(table, ALICE, { type: 'draw' }), 'PLAYABLE_CARD_HELD');
  });

  it('gives a player whose draw pile ran dry an unplayable result and passes the turn', () => {
    const table = makeTable(
      { [ALICE]: ['G9', 'B2'], [BOB]: ['Y1', 'Y2'] },
      { drawPile: ['G1', 'Y2'], discardPile: ['R5'] }
    );
    const passed = apply(table, ALICE, { type: 'draw' });
    expect(passed.drawn).toBeNull();
    expect(passed.turnSeat).toBe(1);
    expect(effectsOf(passed)).toContain('drew-unplayable');
  });

  it('applies Wild Draw Six and Wild Draw Ten and asks for a colour', () => {
    const six = apply(
      makeTable({ [ALICE]: ['W6', 'Y1'], [BOB]: ['G1'] }),
      ALICE,
      { type: 'play', card: 'W6', colour: 'blue' }
    );
    expect(six.penalty).toMatchObject({ amount: 6, targetId: BOB });
    expect(six.activeColour).toBe('blue');
    expectIllegal(
      () => apply(makeTable({ [ALICE]: ['W10', 'Y1'], [BOB]: ['G1'] }), ALICE, { type: 'play', card: 'W10' }),
      'COLOUR_REQUIRED'
    );
    const ten = apply(
      makeTable({ [ALICE]: ['W10', 'Y1'], [BOB]: ['G1'] }),
      ALICE,
      { type: 'play', card: 'W10', colour: 'green' }
    );
    expect(ten.penalty?.amount).toBe(10);
  });

  it('plays Wild Reverse Draw Four against the next player in the new direction', () => {
    const threeWay = apply(
      makeTable({ [ALICE]: ['WR4', 'Y1'], [BOB]: ['G1'], [CAROL]: ['B1'] }),
      ALICE,
      { type: 'play', card: 'WR4', colour: 'yellow' }
    );
    expect(threeWay.direction).toBe(-1);
    expect(threeWay.penalty).toMatchObject({ targetId: CAROL, amount: 4 });
    expect(threeWay.seats[threeWay.turnSeat]).toBe(CAROL);
  });

  it('with two players, Wild Reverse Draw Four makes the player who played it draw, and they may stack it back', () => {
    const played = apply(
      makeTable({ [ALICE]: ['WR4', 'Y1'], [BOB]: ['G1', 'G2'] }),
      ALICE,
      { type: 'play', card: 'WR4', colour: 'yellow' }
    );
    expect(played.penalty).toMatchObject({ targetId: ALICE, playedById: ALICE, amount: 4 });
    expect(played.seats[played.turnSeat]).toBe(ALICE);

    const sentBack = apply(
      makeTable({ [ALICE]: ['W6', 'Y1'], [BOB]: ['G1', 'G2'] }, {
        penalty: {
          targetId: ALICE,
          playedById: BOB,
          amount: 4,
          source: 'wild-reverse-draw-four',
          challengeColour: null,
          challengeable: false,
          stackable: true,
        },
        discardPile: ['WR4'],
        activeColour: 'yellow',
        direction: -1,
      }),
      ALICE,
      { type: 'play', card: 'W6', colour: 'green' }
    );
    expect(sentBack.penalty).toMatchObject({ targetId: BOB, amount: 10 });
  });

  it('keeps the penalty total on the table until a player takes it', () => {
    const stacked = apply(
      makeTable({ [ALICE]: ['BD', 'Y1'], [BOB]: ['BD', 'G1'], [CAROL]: ['G2'] }, { discardPile: ['B5'], activeColour: 'blue' }),
      ALICE,
      { type: 'play', card: 'BD' }
    );
    const doubled = apply(stacked, BOB, { type: 'play', card: 'BD' });
    expect(doubled.penalty?.amount).toBe(4);
    expect(doubled.penalty?.targetId).toBe(CAROL);
  });
});

describe('special cards', () => {
  it('makes a 7 swap hands with the chosen player', () => {
    const table = makeTable({ [ALICE]: ['R7', 'Y1'], [BOB]: ['G1', 'G2', 'G3'] });
    expectIllegal(() => apply(table, ALICE, { type: 'play', card: 'R7' }), 'TARGET_REQUIRED');
    expectIllegal(() => apply(table, ALICE, { type: 'play', card: 'R7', target: ALICE }), 'INVALID_TARGET');
    expectIllegal(() => apply(table, ALICE, { type: 'play', card: 'R7', target: 'ghost' }), 'INVALID_TARGET');

    const swapped = apply(table, ALICE, { type: 'play', card: 'R7', target: BOB });
    expect(swapped.hands[ALICE]).toEqual(['G1', 'G2', 'G3']);
    expect(swapped.hands[BOB]).toEqual(['Y1']);
    expect(swapped.turnSeat).toBe(1);
    expect(effectsOf(swapped)).toContain('seven-swap');
  });

  it('refuses a swap target on any card other than a 7', () => {
    const table = makeTable({ [ALICE]: ['R8', 'Y1'], [BOB]: ['G1'] });
    expectIllegal(() => apply(table, ALICE, { type: 'play', card: 'R8', target: BOB }), 'TARGET_NOT_ALLOWED');
  });

  it('passes every hand one place in the direction of play on a 0', () => {
    const table = makeTable({
      [ALICE]: ['R0', 'Y1'],
      [BOB]: ['G1', 'G2'],
      [CAROL]: ['B3', 'B4', 'B5'],
    });
    const passed = apply(table, ALICE, { type: 'play', card: 'R0' });
    expect(passed.hands[BOB]).toEqual(['Y1']);
    expect(passed.hands[CAROL]).toEqual(['G1', 'G2']);
    expect(passed.hands[ALICE]).toEqual(['B3', 'B4', 'B5']);
    expect(passed.turnSeat).toBe(1);
    expect(effectsOf(passed)).toContain('zero-pass');
  });

  it('tucks every card of the Discard All colour under it', () => {
    const table = makeTable({ [ALICE]: ['RA', 'R4', 'R6', 'Y2'], [BOB]: ['G1'] });
    const discarded = apply(table, ALICE, { type: 'play', card: 'RA' });
    expect(discarded.hands[ALICE]).toEqual(['Y2']);
    expect(discarded.discardPile.slice(-3)).toEqual(['R4', 'R6', 'RA']);
    expect(discarded.activeColour).toBe('red');
    expect(effectsOf(discarded)).toContain('discard-all');
    expect(discarded.turnSeat).toBe(1);
  });

  it('lets Skip Everyone take another turn for the same player', () => {
    const table = makeTable({ [ALICE]: ['RE', 'Y1'], [BOB]: ['G1'] });
    const again = apply(table, ALICE, { type: 'play', card: 'RE' });
    expect(again.turnSeat).toBe(0);
    expect(effectsOf(again)).toContain('skip-everyone');
  });

  it('skips the next active player with a Skip and reverses with a Reverse', () => {
    const table = makeTable({ [ALICE]: ['RS', 'Y1'], [BOB]: ['G1'], [CAROL]: ['G2'] });
    const skipped = apply(table, ALICE, { type: 'play', card: 'RS' });
    expect(skipped.seats[skipped.turnSeat]).toBe(CAROL);

    const reversed = apply(makeTable({ [ALICE]: ['RR', 'Y1'], [BOB]: ['G1'], [CAROL]: ['G2'] }), ALICE, {
      type: 'play',
      card: 'RR',
    });
    expect(reversed.direction).toBe(-1);
    expect(reversed.seats[reversed.turnSeat]).toBe(CAROL);
  });

  it('makes a Reverse with two players go again', () => {
    const reversed = apply(makeTable({ [ALICE]: ['RR', 'Y1'], [BOB]: ['G1'] }), ALICE, {
      type: 'play',
      card: 'RR',
    });
    expect(reversed.turnSeat).toBe(0);
    expect(effectsOf(reversed)).toContain('skip');
  });

  it('makes a Skip with two players return to the same player', () => {
    const skipped = apply(makeTable({ [ALICE]: ['RS', 'Y1'], [BOB]: ['G1'] }), ALICE, {
      type: 'play',
      card: 'RS',
    });
    expect(skipped.turnSeat).toBe(0);
  });

  it('starts Wild Color Roulette: the next player names a colour and takes the turn', () => {
    const table = makeTable({ [ALICE]: ['Y1', 'G2'], [BOB]: ['WC', 'G3'] }, { turnSeat: 1 });
    const started = apply(table, BOB, { type: 'play', card: 'WC' });
    expect(started.colourChoice).toBe(ALICE);
    expect(started.seats[started.turnSeat]).toBe(ALICE);
    expect(effectsOf(started)).toContain('wild-color-roulette');
    expectIllegal(() => apply(started, BOB, { type: 'draw' }), 'COLOUR_CHOICE_PENDING');
    expectIllegal(() => apply(started, ALICE, { type: 'play', card: 'Y1' }), 'COLOUR_CHOICE_PENDING');
    expectIllegal(() => apply(makeTable({ [ALICE]: ['WC'] }, { colourChoice: null }), ALICE, {
      type: 'play',
      card: 'WC',
      colour: 'red',
    }), 'COLOUR_NOT_ALLOWED');
  });

  it('reveals cards until the named colour, keeps them all and loses the turn', () => {
    const started = apply(makeTable({ [ALICE]: ['Y1', 'G2'], [BOB]: ['WC', 'G3'] }, {
      discardPile: ['R5', 'WC'],
      activeColour: null,
      drawPile: ['Y4', 'W10', 'G1', 'B1', 'R9'],
      colourChoice: ALICE,
      turnSeat: 0,
    }), ALICE, { type: 'name-colour', colour: 'blue' });
    expect(started.hands[ALICE]).toEqual(['Y1', 'G2', 'Y4', 'W10', 'G1', 'B1']);
    expect(started.drawPile).toEqual(['R9']);
    expect(started.colourChoice).toBeNull();
    expect(started.activeColour).toBe('blue');
    expect(started.seats[started.turnSeat]).toBe(BOB);
    expect(effectsOf(started)).toEqual(['roulette-named', 'roulette-hit']);
  });

  it('keeps every card turned over when the named colour never comes up', () => {
    const named = apply(makeTable({ [ALICE]: ['Y1'], [BOB]: ['G3'] }, {
      discardPile: ['WC'],
      activeColour: null,
      drawPile: ['Y4', 'G2'],
      colourChoice: ALICE,
    }), ALICE, { type: 'name-colour', colour: 'blue' });
    expect(named.hands[ALICE]).toEqual(['Y1', 'Y4', 'G2']);
    expect(named.drawPile).toEqual([]);
    expect(effectsOf(named)).toEqual(['roulette-named']);
    expect(named.seats[named.turnSeat]).toBe(BOB);
  });

  it('refuses to name a colour for someone else', () => {
    const pending = makeTable({ [ALICE]: ['Y1'], [BOB]: ['G3'] }, { colourChoice: ALICE });
    expectIllegal(() => apply(pending, BOB, { type: 'name-colour', colour: 'red' }), 'NO_COLOUR_CHOICE');
    expectIllegal(
      () => apply(makeTable({ [ALICE]: ['Y1'], [BOB]: ['G3'] }), ALICE, { type: 'name-colour', colour: 'red' }),
      'NO_COLOUR_CHOICE'
    );
  });
});

describe('plays and legality', () => {
  it('refuses a card that does not match and a card not in hand', () => {
    const table = makeTable({ [ALICE]: ['G9', 'Y1'], [BOB]: ['G1'] });
    expectIllegal(() => apply(table, ALICE, { type: 'play', card: 'G9' }), 'CARD_DOES_NOT_MATCH');
    expectIllegal(() => apply(table, ALICE, { type: 'play', card: 'R3' }), 'CARD_NOT_IN_HAND');
  });

  it('refuses a play out of turn', () => {
    const table = makeTable({ [ALICE]: ['R1'], [BOB]: ['R2'] });
    expectIllegal(() => apply(table, BOB, { type: 'play', card: 'R2' }), 'NOT_YOUR_TURN');
  });

  it('refuses a colour on a coloured card and no colour on a wild', () => {
    expectIllegal(
      () => apply(makeTable({ [ALICE]: ['R1', 'Y1'], [BOB]: ['G1'] }), ALICE, { type: 'play', card: 'R1', colour: 'red' }),
      'COLOUR_NOT_ALLOWED'
    );
    expectIllegal(
      () => apply(makeTable({ [ALICE]: ['WR4', 'Y1'], [BOB]: ['G1'] }), ALICE, { type: 'play', card: 'WR4' }),
      'COLOUR_REQUIRED'
    );
  });

  it('matches by colour, number and symbol', () => {
    const byNumber = apply(makeTable({ [ALICE]: ['B5', 'Y1'], [BOB]: ['G1'] }, { discardPile: ['R5'] }), ALICE, {
      type: 'play',
      card: 'B5',
    });
    expect(effectsOf(byNumber)).toContain('matched-number');
    const bySymbol = apply(
      makeTable({ [ALICE]: ['GE', 'Y1'], [BOB]: ['G1'] }, { discardPile: ['BE'], activeColour: 'blue' }),
      ALICE,
      { type: 'play', card: 'GE' }
    );
    expect(effectsOf(bySymbol)).toContain('skip-everyone');
  });

  it('rejects a play that calls UNO with more than one card left', () => {
    const table = makeTable({ [ALICE]: ['R1', 'R2', 'R3'], [BOB]: ['G1'] });
    expectIllegal(() => apply(table, ALICE, { type: 'play', card: 'R1', uno: true }), 'UNO_NOT_LAST_CARD');
  });

  it('opens a Caught window when a player is left with one card without calling UNO, and Caught draws two', () => {
    const table = makeTable({ [ALICE]: ['R1', 'Y1'], [BOB]: ['G1'] });
    const down = apply(table, ALICE, { type: 'play', card: 'R1' });
    expect(down.caughtWindow).toEqual({ offenderId: ALICE });
    expect(effectsOf(down)).toContain('uno-missed');

    const caught = apply(down, BOB, { type: 'catch' });
    expect(caught.hands[ALICE]).toHaveLength(3);
    expect(caught.caughtWindow).toBeNull();
    expect(effectsOf(caught)).toContain('caught');
  });

  it('records UNO when called and does not open a Caught window', () => {
    const table = makeTable({ [ALICE]: ['R1', 'Y1'], [BOB]: ['G1'] });
    const called = apply(table, ALICE, { type: 'play', card: 'R1', uno: true });
    expect(called.caughtWindow).toBeNull();
    expect(called.unoCalled).toContain(ALICE);
    expect(effectsOf(called)).toContain('uno');
  });

  it('refuses a Caught on yourself or with nothing to catch', () => {
    const down = apply(makeTable({ [ALICE]: ['R1', 'Y1'], [BOB]: ['G1'] }), ALICE, { type: 'play', card: 'R1' });
    expectIllegal(() => apply(down, ALICE, { type: 'catch' }), 'CANNOT_CATCH_OWN');
    expectIllegal(() => apply(makeTable({ [ALICE]: ['R1'], [BOB]: ['G1'] }), BOB, { type: 'catch' }), 'NOTHING_TO_CATCH');
  });

  it('refuses pass and challenge and choose-colour as not part of the variant', () => {
    const table = makeTable({ [ALICE]: ['R1'], [BOB]: ['G1'] });
    expectIllegal(() => apply(table, ALICE, { type: 'pass' }), 'UNSUPPORTED_ACTION');
    expectIllegal(() => apply(table, ALICE, { type: 'challenge' }), 'UNSUPPORTED_ACTION');
    expectIllegal(() => apply(table, ALICE, { type: 'choose-colour', colour: 'red' }), 'UNSUPPORTED_ACTION');
  });

  it('ends the round when a player plays their last card and scores the others', () => {
    const table = makeTable({ [ALICE]: ['R3'], [BOB]: ['G9', 'WC'] });
    const won = apply(table, ALICE, { type: 'play', card: 'R3' });
    expect(won.winnerId).toBe(ALICE);
    expect(effectsOf(won)).toContain('went-out');
    expect(unoNoMercyEngine.roundScores(won)).toEqual({
      enteredBy: ALICE,
      entries: [
        { playerId: ALICE, value: 0 },
        { playerId: BOB, value: 59 },
      ],
    });
  });

  it('returns no round scores while the round is live', () => {
    expect(unoNoMercyEngine.roundScores(makeTable({ [ALICE]: ['R1'], [BOB]: ['G1'] }))).toBeNull();
  });
});

describe('the Mercy rule', () => {
  it('eliminates a player who reaches 25 cards, sets the hand aside and leaves the last player standing to win', () => {
    const twentyFour = Array.from({ length: 24 }, () => 'Y1');
    const table = makeTable(
      { [ALICE]: twentyFour, [BOB]: ['BD', 'G1'] },
      { discardPile: ['B5'], activeColour: 'blue', drawPile: ['G2', 'G4', 'G6'], turnSeat: 1 }
    );
    const played = apply(table, BOB, { type: 'play', card: 'BD' });
    const taken = apply(played, ALICE, { type: 'draw' });
    expect(taken.eliminated[ALICE]).toHaveLength(ELIMINATION_HANDS);
    expect(taken.hands[ALICE]).toEqual([]);
    expect(taken.setAside).toHaveLength(ELIMINATION_HANDS);
    expect(taken.winnerId).toBe(BOB);
    expect(effectsOf(taken)).toContain('eliminated');
    expect(unoNoMercyEngine.roundScores(taken)).toEqual({
      enteredBy: BOB,
      entries: [
        { playerId: ALICE, value: 24 + 2 },
        { playerId: BOB, value: 0 },
      ],
    });
  });

  it('skips an eliminated player on the turn order and keeps the round going with three players', () => {
    const table = makeTable(
      {
        [ALICE]: ['B1', 'Y1'],
        [BOB]: ['BD', 'G1'],
        [CAROL]: Array.from({ length: 24 }, () => 'Y9'),
      },
      { discardPile: ['B5'], activeColour: 'blue', drawPile: ['G2', 'G4', 'G6', 'G8'], turnSeat: 1 }
    );
    const played = apply(table, BOB, { type: 'play', card: 'BD' });
    expect(played.seats[played.turnSeat]).toBe(CAROL);
    const eliminated = apply(played, CAROL, { type: 'draw' });
    expect(eliminated.eliminated[CAROL]).toBeDefined();
    expect(eliminated.winnerId).toBeNull();
    expect(eliminated.seats[eliminated.turnSeat]).toBe(ALICE);
    const aliceDone = apply(eliminated, ALICE, { type: 'play', card: 'B1' });
    expect(aliceDone.seats[aliceDone.turnSeat]).toBe(BOB);
    expectIllegal(() => apply(eliminated, CAROL, { type: 'catch' }), 'ELIMINATED');
  });

  it('puts the set-aside hands back into the draw pile at the next reshuffle', () => {
    const table = makeTable(
      { [ALICE]: ['Y1'], [BOB]: ['G1'] },
      { drawPile: [], discardPile: ['R5', 'G3'], setAside: ['Y9', 'Y8'], eliminated: { [CAROL]: ['Y9', 'Y8'] } }
    );
    const drawn = drawNoMercyCard(table, zeroRandom);
    expect(drawn.reshuffled).toBe(true);
    expect(drawn.table.setAside).toEqual([]);
    expect(drawn.table.discardPile).toEqual(['G3']);
    expect(sortedCopy([...drawn.table.drawPile, drawn.code ?? ''])).toEqual(sortedCopy(['R5', 'Y9', 'Y8']));
  });

  it('scores an eliminated player by the hand they held when they were set aside', () => {
    const table = makeTable(
      { [ALICE]: ['R3'], [BOB]: ['G9', 'WC'] },
      { eliminated: { [CAROL]: ['Y9', 'Y8'] }, setAside: [], seats: [ALICE, BOB, CAROL] }
    );
    const won = apply(table, ALICE, { type: 'play', card: 'R3' });
    expect(unoNoMercyEngine.roundScores(won)?.entries).toEqual([
      { playerId: ALICE, value: 0 },
      { playerId: BOB, value: 59 },
      { playerId: CAROL, value: 17 },
    ]);
  });
});

describe('privacy', () => {
  it('shows a player only their own hand and the others as counts', () => {
    const table = makeTable({ [ALICE]: ['R1', 'Y1'], [BOB]: ['G7', 'G8', 'G9'] });
    const view = viewForNoMercyPlayer(table, BOB);
    expect(view.hand).toEqual(['G7', 'G8', 'G9']);
    expect(view.seats).toEqual([
      { playerId: ALICE, cardCount: 2, saidUno: false, eliminated: false },
      { playerId: BOB, cardCount: 3, saidUno: false, eliminated: false },
    ]);
    expect(view.revealedHands).toBeNull();
    expect(JSON.stringify(view)).not.toContain('"R1"');
    expect(JSON.stringify(view)).not.toContain('"Y1"');
  });

  it('gives spectators no hand and never sends the piles or set-aside cards', () => {
    const table = makeTable(
      { [ALICE]: ['R1'], [BOB]: ['G1'] },
      { setAside: ['Y9', 'Y8'], eliminated: { [CAROL]: ['Y9', 'Y8'] } }
    );
    const view = viewForNoMercyPlayer(table, null);
    expect(view.hand).toEqual([]);
    expect(view.playable).toEqual([]);
    expect(view.drawPileCount).toBe(FILLER_PILE.length);
    expect(Object.keys(view)).not.toContain('drawPile');
    expect(JSON.stringify(view)).not.toContain('"Y9"');
  });

  it('shows the drawn card only to the player who drew it', () => {
    const table = makeTable(
      { [ALICE]: ['G9', 'B2'], [BOB]: ['Y1', 'Y2'] },
      { drawPile: ['G1', 'Y2', 'R8', 'B9'] }
    );
    const drawn = apply(table, ALICE, { type: 'draw' });
    expect(viewForNoMercyPlayer(drawn, ALICE).drawnCard).toBe('R8');
    expect(viewForNoMercyPlayer(drawn, BOB).drawnCard).toBeNull();
  });

  it('reveals hands, eliminated snapshots included, only once the round is over', () => {
    const table = makeTable(
      { [ALICE]: ['R3'], [BOB]: ['G9', 'WC'] },
      { eliminated: { [CAROL]: ['Y9', 'Y8'] }, seats: [ALICE, BOB, CAROL] }
    );
    const over = apply(table, ALICE, { type: 'play', card: 'R3' });
    const view = viewForNoMercyPlayer(over, BOB);
    expect(view.revealedHands).toEqual({ [ALICE]: [], [BOB]: ['G9', 'WC'], [CAROL]: ['Y9', 'Y8'] });
  });
});

describe('random games', () => {
  it('conserves every card through 300 random moves, eliminated hands included', () => {
    const rng = seededRandomBelow(20260312);
    const deckSorted = sortedCopy(buildNoMercyDeck());
    let table = startNoMercyRound({ round: 1, dealNumber: 1, decks: 1, seats: THREE, randomBelow: rng });
    let movesPlayed = 0;
    let roundsFinished = 0;

    while (movesPlayed < 300) {
      if (table.winnerId !== null) {
        roundsFinished += 1;
        table = startNoMercyRound({ round: roundsFinished + 1, dealNumber: roundsFinished + 1, decks: 1, seats: THREE, randomBelow: rng });
        continue;
      }
      const actor = table.colourChoice ?? table.seats[table.turnSeat];
      const move = randomLegalMove(table, actor, rng);
      if (!move) break;
      table = apply(table, actor, move, rng);
      movesPlayed += 1;

      expect(sortedCopy(allCardsOf(table))).toEqual(deckSorted);
      for (const playerId of table.seats) {
        if (table.eliminated[playerId] !== undefined) {
          expect(table.hands[playerId]).toEqual([]);
        } else if (table.winnerId === null) {
          expect(table.hands[playerId].length).toBeLessThan(ELIMINATION_HANDS);
        }
      }
    }

    expect(movesPlayed).toBe(300);
    expect(allCardsOf(table)).toHaveLength(FULL_DECK_SIZE);
  });
});

function randomLegalMove(table: NoMercyTable, actor: string, rng: RandomBelow): UnoAction | null {
  const candidates: UnoAction[] = [];
  if (table.colourChoice === actor) {
    for (const colour of UNO_COLOURS) candidates.push({ type: 'name-colour', colour });
  } else {
    const hand = table.hands[actor] ?? [];
    const others = table.seats.filter((id) => id !== actor);
    for (const code of hand) {
      const colours: Array<UnoColour | undefined> = [undefined, ...UNO_COLOURS];
      const targets: Array<string | undefined> = [undefined, ...others];
      for (const colour of colours) {
        for (const target of targets) {
          candidates.push({ type: 'play', card: code, colour, target });
          candidates.push({ type: 'play', card: code, colour, target, uno: true });
        }
      }
    }
    candidates.push({ type: 'draw' });
    candidates.push({ type: 'catch' });
  }
  const shuffled = candidates
    .map((candidate) => ({ candidate, key: rng(1_000_000) }))
    .sort((a, b) => a.key - b.key)
    .map((entry) => entry.candidate);
  for (const candidate of shuffled) {
    try {
      applyNoMercyAction(table, actor, candidate, rng);
      return candidate;
    } catch (error) {
      if (!(error instanceof IllegalLiveActionError)) throw error;
    }
  }
  return null;
}
