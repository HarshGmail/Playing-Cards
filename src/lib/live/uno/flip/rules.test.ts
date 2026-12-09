import { describe, expect, it } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { IllegalLiveActionError } from '../../engine';
import { applyUnoAction } from '../core/actions';
import { storedCardCode } from '../core/faces';
import type { UnoAction, UnoTable } from '../core/types';
import { buildFlipDeck, FLIP_HAND_SIZE } from './deck';
import { unoFlipEngine } from './engine';
import { unoFlipRules } from './rules';

const ALICE = 'alice';
const BOB = 'bob';
const CAROL = 'carol';
const TWO_PLAYERS = [ALICE, BOB];
const THREE_PLAYERS = [ALICE, BOB, CAROL];
const DRAW_PILE = [
  storedCardCode('G7', 'O7'),
  storedCardCode('B8', 'U8'),
  storedCardCode('Y9', 'T9'),
  storedCardCode('G1', 'O1'),
  storedCardCode('B2', 'U2'),
  storedCardCode('Y3', 'T3'),
  storedCardCode('G4', 'O4'),
];

const zeroRandom: RandomBelow = () => 0;
const lastIndexRandom: RandomBelow = (exclusiveMax) => exclusiveMax - 1;

function card(light: string, dark: string): string {
  return storedCardCode(light, dark);
}

function makeTable(hands: Record<string, string[]>, overrides: Partial<UnoTable> = {}): UnoTable {
  return {
    round: 1,
    dealNumber: 1,
    seats: Object.keys(hands),
    hands,
    drawPile: [...DRAW_PILE],
    discardPile: [card('R5', 'P5')],
    side: 'light',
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
    ...overrides,
  };
}

function act(
  table: UnoTable,
  playerId: string,
  action: UnoAction,
  randomBelow: RandomBelow = zeroRandom
): UnoTable {
  return applyUnoAction(unoFlipRules, table, playerId, action, randomBelow);
}

function errorCodeOf(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (err) {
    return err instanceof IllegalLiveActionError ? err.code : null;
  }
}

function turnOf(table: UnoTable): string {
  return table.seats[table.turnSeat];
}

function startWith(opening: string, seats: string[], randomBelow: RandomBelow = zeroRandom): UnoTable {
  const deck = buildFlipDeck();
  deck.splice(deck.indexOf(opening), 1);
  const dealCount = FLIP_HAND_SIZE * seats.length;
  return unoFlipEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats,
    randomBelow,
    deckOrder: [...deck.slice(0, dealCount), opening, ...deck.slice(dealCount)],
  }) as UnoTable;
}

const FILLER_HAND = [card('B7', 'U7'), card('G2', 'O2')];

describe('light side actions', () => {
  it('Draw One makes the next player draw one and miss a turn', () => {
    const table = makeTable({ [ALICE]: [card('RI', 'PV'), FILLER_HAND[0]], [BOB]: FILLER_HAND });
    const played = act(table, ALICE, { type: 'play', card: 'RI' });
    expect(played.penalty).toMatchObject({
      targetId: BOB,
      amount: 1,
      source: 'draw-one',
      challengeable: false,
      stackable: false,
    });
    expect(turnOf(played)).toBe(BOB);
    const drawn = act(played, BOB, { type: 'draw' });
    expect(drawn.hands[BOB]).toHaveLength(FILLER_HAND.length + 1);
    expect(drawn.penalty).toBeNull();
    expect(turnOf(drawn)).toBe(ALICE);
    expect(drawn.lastEvent?.effects).toContain('drew-penalty');
  });

  it('a Draw One cannot be stacked on a pending Draw One', () => {
    const table = makeTable({ [ALICE]: [card('RI', 'PV'), FILLER_HAND[0]], [BOB]: [card('RI', 'PV'), FILLER_HAND[1]] });
    const played = act(table, ALICE, { type: 'play', card: 'RI' });
    expect(errorCodeOf(() => act(played, BOB, { type: 'play', card: 'RI' }))).toBe('MUST_TAKE_PENALTY');
  });

  it('a Draw One can be played on another Draw One by symbol', () => {
    const table = makeTable(
      { [ALICE]: [card('RI', 'PV'), FILLER_HAND[0]], [BOB]: FILLER_HAND },
      { discardPile: [card('BI', 'UV')], activeColour: 'blue' }
    );
    const played = act(table, ALICE, { type: 'play', card: 'RI' });
    expect(played.lastEvent?.effects).toContain('matched-symbol');
  });

  it('Reverse turns the direction back with three players', () => {
    const table = makeTable({
      [ALICE]: [card('RR', 'PR'), FILLER_HAND[0]],
      [BOB]: FILLER_HAND,
      [CAROL]: FILLER_HAND,
    });
    const played = act(table, ALICE, { type: 'play', card: 'RR' });
    expect(played.direction).toBe(-1);
    expect(turnOf(played)).toBe(CAROL);
    expect(played.lastEvent?.effects).toContain('reverse');
  });

  it('Reverse with two players works like a Skip', () => {
    const table = makeTable({ [ALICE]: [card('RR', 'PR'), FILLER_HAND[0]], [BOB]: FILLER_HAND });
    const played = act(table, ALICE, { type: 'play', card: 'RR' });
    expect(turnOf(played)).toBe(ALICE);
    expect(played.lastEvent?.effects).toContain('skip');
  });

  it('Skip passes over the next player', () => {
    const table = makeTable({
      [ALICE]: [card('RS', 'PE'), FILLER_HAND[0]],
      [BOB]: FILLER_HAND,
      [CAROL]: FILLER_HAND,
    });
    const played = act(table, ALICE, { type: 'play', card: 'RS' });
    expect(turnOf(played)).toBe(CAROL);
    expect(played.lastEvent?.effects).toContain('skip');
  });

  it('a Wild takes the colour chosen from the Light palette', () => {
    const table = makeTable({ [ALICE]: [card('W', 'W'), FILLER_HAND[0]], [BOB]: FILLER_HAND });
    const played = act(table, ALICE, { type: 'play', card: 'W', colour: 'blue' });
    expect(played.activeColour).toBe('blue');
    expect(played.lastEvent?.effects).toContain('wild');
    expect(turnOf(played)).toBe(BOB);
  });

  it('a Wild refuses a colour from the other side', () => {
    const table = makeTable({ [ALICE]: [card('W', 'W'), FILLER_HAND[0]], [BOB]: FILLER_HAND });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'W', colour: 'pink' }))).toBe(
      'COLOUR_NOT_IN_PALETTE'
    );
  });

  it('a Wild Draw Two makes the next player draw 2 and miss a turn', () => {
    const table = makeTable({
      [ALICE]: [card('W2', 'WD'), card('G7', 'O7')],
      [BOB]: FILLER_HAND,
    });
    const played = act(table, ALICE, { type: 'play', card: 'W2', colour: 'green' });
    expect(played.penalty).toMatchObject({
      targetId: BOB,
      amount: 2,
      challengeable: true,
      stackable: false,
      challengeColour: 'red',
      source: 'wild-draw-two',
    });
    expect(played.penalty?.untilColour ?? null).toBeNull();
    expect(played.lastEvent?.effects).toContain('wild-draw-two');
  });

  it('a guilty challenge of a Wild Draw Two makes the player who played it draw 2', () => {
    const table = makeTable({
      [ALICE]: [card('W2', 'WD'), card('R7', 'P7')],
      [BOB]: FILLER_HAND,
    });
    const played = act(table, ALICE, { type: 'play', card: 'W2', colour: 'green' });
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(challenged.hands[ALICE]).toHaveLength(3);
    expect(challenged.hands[BOB]).toHaveLength(FILLER_HAND.length);
    expect(challenged.penalty).toBeNull();
    expect(turnOf(challenged)).toBe(BOB);
    expect(challenged.lastEvent?.effects).toContain('challenge-guilty');
  });

  it('an innocent challenge of a Wild Draw Two makes the challenger draw 4 and miss a turn', () => {
    const table = makeTable({
      [ALICE]: [card('W2', 'WD'), card('G7', 'O7')],
      [BOB]: FILLER_HAND,
    });
    const played = act(table, ALICE, { type: 'play', card: 'W2', colour: 'green' });
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(challenged.hands[BOB]).toHaveLength(FILLER_HAND.length + 4);
    expect(challenged.hands[ALICE]).toHaveLength(1);
    expect(turnOf(challenged)).toBe(ALICE);
    expect(challenged.lastEvent?.effects).toContain('challenge-innocent');
  });
});

describe('dark side actions', () => {
  const DARK_PINK_TABLE = { side: 'dark' as const, activeColour: 'pink' as const };

  it('Draw Five makes the next player draw five and miss a turn', () => {
    const table = makeTable(
      { [ALICE]: [card('RI', 'PV'), FILLER_HAND[0]], [BOB]: FILLER_HAND },
      DARK_PINK_TABLE
    );
    const played = act(table, ALICE, { type: 'play', card: 'PV' });
    expect(played.penalty).toMatchObject({
      targetId: BOB,
      amount: 5,
      challengeable: false,
      stackable: false,
      source: 'draw-five',
    });
    const drawn = act(played, BOB, { type: 'draw' });
    expect(drawn.hands[BOB]).toHaveLength(FILLER_HAND.length + 5);
    expect(turnOf(drawn)).toBe(ALICE);
  });

  it('Skip Everyone skips every other player, so the same player plays again', () => {
    const table = makeTable(
      { [ALICE]: [card('RS', 'PE'), FILLER_HAND[0]], [BOB]: FILLER_HAND, [CAROL]: FILLER_HAND },
      DARK_PINK_TABLE
    );
    const played = act(table, ALICE, { type: 'play', card: 'PE' });
    expect(turnOf(played)).toBe(ALICE);
    expect(played.lastEvent?.effects).toContain('skip-everyone');
  });

  it('Skip Everyone with two players also returns the turn to the player', () => {
    const table = makeTable(
      { [ALICE]: [card('RS', 'PE'), FILLER_HAND[0]], [BOB]: FILLER_HAND },
      DARK_PINK_TABLE
    );
    expect(turnOf(act(table, ALICE, { type: 'play', card: 'PE' }))).toBe(ALICE);
  });

  it('Reverse on the Dark Side reverses direction', () => {
    const table = makeTable(
      { [ALICE]: [card('RR', 'PR'), FILLER_HAND[0]], [BOB]: FILLER_HAND, [CAROL]: FILLER_HAND },
      DARK_PINK_TABLE
    );
    const played = act(table, ALICE, { type: 'play', card: 'PR' });
    expect(played.direction).toBe(-1);
    expect(turnOf(played)).toBe(CAROL);
  });

  it('Wild Draw Color makes the next player draw until the chosen colour, then miss a turn', () => {
    const table = makeTable(
      { [ALICE]: [card('W2', 'WD'), FILLER_HAND[0]], [BOB]: FILLER_HAND },
      { ...DARK_PINK_TABLE, drawPile: [card('R1', 'P1'), card('Y9', 'T9'), card('G1', 'O1')] }
    );
    const played = act(table, ALICE, { type: 'play', card: 'WD', colour: 'teal' });
    expect(played.penalty).toMatchObject({
      targetId: BOB,
      amount: 0,
      untilColour: 'teal',
      challengeable: true,
      challengeColour: 'pink',
      source: 'wild-draw-color',
    });
    const drawn = act(played, BOB, { type: 'draw' });
    expect(drawn.hands[BOB]).toEqual([...FILLER_HAND, card('R1', 'P1'), card('Y9', 'T9')]);
    expect(drawn.drawPile).toEqual([card('G1', 'O1')]);
    expect(turnOf(drawn)).toBe(ALICE);
  });

  it('a guilty challenge of Wild Draw Color makes the player who played it draw until the colour', () => {
    const table = makeTable(
      { [ALICE]: [card('W2', 'WD'), card('R2', 'P2')], [BOB]: FILLER_HAND },
      { ...DARK_PINK_TABLE, drawPile: [card('R1', 'P1'), card('Y9', 'T9'), card('G1', 'O1')] }
    );
    const played = act(table, ALICE, { type: 'play', card: 'WD', colour: 'teal' });
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(challenged.hands[ALICE]).toEqual([card('R2', 'P2'), card('R1', 'P1'), card('Y9', 'T9')]);
    expect(challenged.penalty).toBeNull();
    expect(turnOf(challenged)).toBe(BOB);
  });

  it('an innocent challenge of Wild Draw Color makes the challenger draw until the colour plus 2', () => {
    const table = makeTable(
      { [ALICE]: [card('W2', 'WD'), card('G2', 'O2')], [BOB]: FILLER_HAND },
      {
        ...DARK_PINK_TABLE,
        drawPile: [
          card('R1', 'P1'),
          card('Y9', 'T9'),
          card('G1', 'O1'),
          card('G8', 'O8'),
          card('G3', 'O3'),
        ],
      }
    );
    const played = act(table, ALICE, { type: 'play', card: 'WD', colour: 'teal' });
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(challenged.hands[BOB]).toHaveLength(FILLER_HAND.length + 4);
    expect(challenged.drawPile).toEqual([card('G3', 'O3')]);
    expect(turnOf(challenged)).toBe(ALICE);
    expect(challenged.lastEvent?.effects).toContain('challenge-innocent');
  });

  it('a Flip on the Dark Side flips back to the Light Side', () => {
    const table = makeTable(
      { [ALICE]: [card('YK', 'TK'), FILLER_HAND[0]], [BOB]: FILLER_HAND },
      {
        side: 'dark',
        activeColour: 'teal',
        discardPile: [card('R9', 'P9'), card('Y3', 'T3')],
      }
    );
    const flipped = act(table, ALICE, { type: 'play', card: 'TK' });
    expect(flipped.side).toBe('light');
    expect(flipped.activeColour).toBe('red');
    expect(flipped.discardPile).toEqual([card('YK', 'TK'), card('Y3', 'T3'), card('R9', 'P9')]);
  });
});

describe('flip mechanics', () => {
  const FLIP_LIGHT = card('RK', 'PK');

  function flipTable(overrides: Partial<UnoTable> = {}): UnoTable {
    return makeTable(
      { [ALICE]: [FLIP_LIGHT, FILLER_HAND[0]], [BOB]: FILLER_HAND },
      {
        discardPile: [card('G3', 'O3'), card('R9', 'P9')],
        drawPile: [...DRAW_PILE],
        ...overrides,
      }
    );
  }

  it('turns the discard pile over with the Flip at the bottom and the old bottom card open', () => {
    const before = flipTable();
    const flipped = act(before, ALICE, { type: 'play', card: 'RK' });
    expect(flipped.discardPile).toEqual([FLIP_LIGHT, card('R9', 'P9'), card('G3', 'O3')]);
    expect(flipped.side).toBe('dark');
    expect(flipped.activeColour).toBe('orange');
    expect(turnOf(flipped)).toBe(BOB);
  });

  it('turns the draw pile over, reversing its order', () => {
    const flipped = act(flipTable(), ALICE, { type: 'play', card: 'RK' });
    expect(flipped.drawPile).toEqual([...DRAW_PILE].reverse());
  });

  it('keeps every hand as it was, with only the side changing', () => {
    const before = flipTable();
    const flipped = act(before, ALICE, { type: 'play', card: 'RK' });
    expect(flipped.hands[BOB]).toEqual(before.hands[BOB]);
    expect(flipped.hands[ALICE]).toEqual([FILLER_HAND[0]]);
  });

  it('asks the next player to choose a colour when the open card after a flip is a Wild', () => {
    const table = flipTable({ discardPile: [card('W', 'W'), card('R9', 'P9')] });
    const flipped = act(table, ALICE, { type: 'play', card: 'RK' });
    expect(flipped.activeColour).toBeNull();
    expect(flipped.colourChoice).toBe(BOB);
    expect(errorCodeOf(() => act(flipped, BOB, { type: 'play', card: 'B7' }))).toBe('COLOUR_CHOICE_PENDING');
    expect(errorCodeOf(() => act(flipped, ALICE, { type: 'choose-colour', colour: 'pink' }))).toBe(
      'NO_COLOUR_CHOICE'
    );
    expect(errorCodeOf(() => act(flipped, BOB, { type: 'choose-colour', colour: 'red' }))).toBe(
      'COLOUR_NOT_IN_PALETTE'
    );
    const chosen = act(flipped, BOB, { type: 'choose-colour', colour: 'pink' });
    expect(chosen.activeColour).toBe('pink');
    expect(chosen.colourChoice).toBeNull();
  });

  it('refuses a Flip that matches neither colour nor symbol', () => {
    const table = flipTable({ hands: { [ALICE]: [card('BK', 'UK')], [BOB]: FILLER_HAND } });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'BK' }))).toBe('CARD_DOES_NOT_MATCH');
  });

  it('accepts a Flip on another Flip by symbol', () => {
    const table = flipTable({
      hands: { [ALICE]: [card('BK', 'UK')], [BOB]: FILLER_HAND },
      discardPile: [card('RK', 'PK')],
      activeColour: 'red',
    });
    expect(act(table, ALICE, { type: 'play', card: 'BK', colour: undefined }).side).toBe('dark');
  });

  it('a Flip that goes out still flips the table, and the round is scored on that side', () => {
    const table = flipTable({ hands: { [ALICE]: [FLIP_LIGHT], [BOB]: [card('R9', 'P9'), card('W', 'W'), card('B2', 'U2')] } });
    const finished = act(table, ALICE, { type: 'play', card: 'RK' });
    expect(finished.winnerId).toBe(ALICE);
    expect(finished.side).toBe('dark');
    expect(unoFlipEngine.roundScores(finished)?.entries).toEqual([
      { playerId: ALICE, value: 0 },
      { playerId: BOB, value: 51 },
    ]);
  });
});

describe('starting card cases', () => {
  it('an opening Draw One makes the first player draw one and miss the turn', () => {
    const table = startWith(card('RI', 'PV'), TWO_PLAYERS);
    expect(table.hands[ALICE]).toHaveLength(FLIP_HAND_SIZE + 1);
    expect(turnOf(table)).toBe(BOB);
    expect(table.side).toBe('light');
  });

  it('an opening Reverse starts with the last seat and runs the other way', () => {
    const table = startWith(card('RR', 'PR'), THREE_PLAYERS);
    expect(table.direction).toBe(-1);
    expect(turnOf(table)).toBe(CAROL);
  });

  it('an opening Skip passes the first turn to the second seat', () => {
    expect(turnOf(startWith(card('RS', 'PE'), TWO_PLAYERS))).toBe(BOB);
  });

  it('an opening Wild lets the first player choose the colour', () => {
    const table = startWith(card('W', 'W'), TWO_PLAYERS);
    expect(table.colourChoice).toBe(ALICE);
    expect(table.activeColour).toBeNull();
  });

  it('an opening Wild Draw Two goes back into the deck and another card is turned up', () => {
    const table = startWith(card('W2', 'WD'), TWO_PLAYERS, lastIndexRandom);
    expect(table.discardPile).toHaveLength(1);
    expect(table.discardPile[0]).not.toBe(card('W2', 'WD'));
    expect(table.drawPile[table.drawPile.length - 1]).toBe(card('W2', 'WD'));
  });

  it('an opening Flip also goes back into the deck, so play starts on the Light Side', () => {
    const table = startWith(card('RK', 'PK'), TWO_PLAYERS, lastIndexRandom);
    expect(table.discardPile[0]).not.toBe(card('RK', 'PK'));
    expect(table.side).toBe('light');
    expect(table.drawPile[table.drawPile.length - 1]).toBe(card('RK', 'PK'));
  });
});

describe('drawing, passing and going out', () => {
  it('a drawn card that can be played may be played or passed', () => {
    const table = makeTable(
      { [ALICE]: [FILLER_HAND[0]], [BOB]: FILLER_HAND },
      { drawPile: [card('RS', 'PE'), ...DRAW_PILE] }
    );
    const drawn = act(table, ALICE, { type: 'draw' });
    expect(drawn.drawn).toEqual({ playerId: ALICE, code: card('RS', 'PE') });
    expect(turnOf(drawn)).toBe(ALICE);
    expect(errorCodeOf(() => act(drawn, ALICE, { type: 'play', card: 'B7' }))).toBe('DRAWN_CARD_ONLY');
    const passed = act(drawn, ALICE, { type: 'pass' });
    expect(turnOf(passed)).toBe(BOB);
    expect(passed.lastEvent?.effects).toContain('passed');
  });

  it('a drawn card that cannot be played ends the turn at once', () => {
    const table = makeTable(
      { [ALICE]: [FILLER_HAND[0]], [BOB]: FILLER_HAND },
      { drawPile: [card('G9', 'O9'), ...DRAW_PILE] }
    );
    const drawn = act(table, ALICE, { type: 'draw' });
    expect(drawn.drawn).toBeNull();
    expect(turnOf(drawn)).toBe(BOB);
    expect(drawn.lastEvent?.effects).toContain('drew-unplayable');
  });

  it('going out with a Draw Five on the Dark Side still makes the next player draw five', () => {
    const table = makeTable(
      { [ALICE]: [card('RI', 'PV')], [BOB]: FILLER_HAND },
      { side: 'dark', activeColour: 'pink', discardPile: [card('R5', 'P5')] }
    );
    const finished = act(table, ALICE, { type: 'play', card: 'PV' });
    expect(finished.winnerId).toBe(ALICE);
    expect(finished.hands[BOB]).toHaveLength(FILLER_HAND.length + 5);
    expect(finished.lastEvent?.effects).toEqual(
      expect.arrayContaining(['went-out', 'draw-five', 'matched-colour'])
    );
  });

  it('scores the hands on the side the round ends on, and the winner scores 0', () => {
    const hands = { [ALICE]: [], [BOB]: [card('R9', 'P9'), card('W', 'W'), card('B2', 'U2')] };
    const light = makeTable(hands, { winnerId: ALICE, side: 'light' });
    const dark = makeTable(hands, { winnerId: ALICE, side: 'dark' });
    expect(unoFlipEngine.roundScores(light)?.entries.map((entry) => entry.value)).toEqual([0, 51]);
    expect(unoFlipEngine.roundScores(dark)?.entries.map((entry) => entry.value)).toEqual([0, 51]);
  });

  it('has no round score while the round is live', () => {
    expect(unoFlipEngine.roundScores(makeTable({ [ALICE]: [FILLER_HAND[0]], [BOB]: FILLER_HAND }))).toBeNull();
  });
});

describe('UNO and Caught', () => {
  it('playing down to one card without UNO opens a Caught window, and a catch draws two', () => {
    const table = makeTable({ [ALICE]: [card('R7', 'P7'), FILLER_HAND[0]], [BOB]: FILLER_HAND });
    const played = act(table, ALICE, { type: 'play', card: 'R7' });
    expect(played.caughtWindow).toEqual({ offenderId: ALICE });
    expect(played.lastEvent?.effects).toContain('uno-missed');
    const caught = act(played, BOB, { type: 'catch' });
    expect(caught.hands[ALICE]).toHaveLength(3);
    expect(caught.caughtWindow).toBeNull();
    expect(caught.lastEvent?.effects).toContain('caught');
  });

  it('calling UNO on the second-to-last card records the call and opens no window', () => {
    const table = makeTable({ [ALICE]: [card('R7', 'P7'), FILLER_HAND[0]], [BOB]: FILLER_HAND });
    const played = act(table, ALICE, { type: 'play', card: 'R7', uno: true });
    expect(played.unoCalled).toContain(ALICE);
    expect(played.caughtWindow).toBeNull();
    expect(played.lastEvent?.effects).toContain('uno');
  });

  it('refuses a UNO call while more than one card is left', () => {
    const table = makeTable({
      [ALICE]: [card('R7', 'P7'), FILLER_HAND[0], card('R3', 'P3')],
      [BOB]: FILLER_HAND,
    });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'R7', uno: true }))).toBe(
      'UNO_NOT_LAST_CARD'
    );
  });
});
