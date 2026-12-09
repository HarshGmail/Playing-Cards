import { describe, expect, it } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { IllegalLiveActionError } from '../../engine';
import { applyUnoAction } from '../core/actions';
import { parseUnoCard, type UnoColour } from '../core/cards';
import { viewForUnoPlayer } from '../core/view';
import type { UnoAction, UnoTable } from '../core/types';
import { buildClassicDeck } from './deck';
import { unoClassicEngine } from './engine';
import { classicUnoRules } from './rules';

const ALICE = 'alice';
const BOB = 'bob';
const CAROL = 'carol';
const TWO_PLAYERS = [ALICE, BOB];
const THREE_PLAYERS = [ALICE, BOB, CAROL];
const DEAL_COUNT = 7;
const CLASSIC_CARD_COUNT = 108;
const DRAW_PILE_FILLER = ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8', 'Y9', 'Y0', 'G1', 'G2'];

const zeroRandom: RandomBelow = () => 0;
const lastIndexRandom: RandomBelow = (exclusiveMax) => exclusiveMax - 1;

function neverShuffle(): number {
  throw new Error('a scripted deck must not be shuffled');
}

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

function makeTable(hands: Record<string, string[]>, overrides: Partial<UnoTable> = {}): UnoTable {
  return {
    round: 1,
    dealNumber: 1,
    seats: Object.keys(hands),
    hands,
    drawPile: [...DRAW_PILE_FILLER],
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
    ...overrides,
  };
}

function act(
  table: UnoTable,
  playerId: string,
  action: UnoAction,
  randomBelow: RandomBelow = zeroRandom
): UnoTable {
  return applyUnoAction(classicUnoRules, table, playerId, action, randomBelow);
}

function errorCodeOf(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (err) {
    return err instanceof IllegalLiveActionError ? err.code : null;
  }
}

function allCardsOf(table: UnoTable): string[] {
  return [...Object.values(table.hands).flat(), ...table.drawPile, ...table.discardPile];
}

function deckWithOpening(opening: string, seatCount: number): string[] {
  const deck = buildClassicDeck();
  deck.splice(deck.indexOf(opening), 1);
  const dealCount = DEAL_COUNT * seatCount;
  return [...deck.slice(0, dealCount), opening, ...deck.slice(dealCount)];
}

function startWith(opening: string, seats: string[] = TWO_PLAYERS, randomBelow = zeroRandom) {
  return unoClassicEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats,
    randomBelow,
    deckOrder: deckWithOpening(opening, seats.length),
  });
}

describe('dealing and the opening card', () => {
  it('deals seven cards to each seat and turns one card face up', () => {
    const table = startWith('B5', THREE_PLAYERS);
    for (const seat of THREE_PLAYERS) expect(table.hands[seat]).toHaveLength(DEAL_COUNT);
    expect(table.discardPile).toEqual(['B5']);
    expect(allCardsOf(table)).toHaveLength(CLASSIC_CARD_COUNT);
  });

  it('keeps all 108 cards through a random shuffle and deal', () => {
    const table = unoClassicEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: THREE_PLAYERS,
      randomBelow: seededRandomBelow(7),
    });
    expect(allCardsOf(table)).toHaveLength(CLASSIC_CARD_COUNT);
    expect(table.discardPile).toHaveLength(1);
  });

  it('lets a draw two on the opening card hit the first player, who then loses a turn', () => {
    const table = startWith('RD');
    expect(table.hands[ALICE]).toHaveLength(DEAL_COUNT + 2);
    expect(table.turnSeat).toBe(1);
  });

  it('starts with the dealer and reverses direction on an opening reverse', () => {
    const table = startWith('RR', THREE_PLAYERS);
    expect(table.turnSeat).toBe(2);
    expect(table.direction).toBe(-1);
  });

  it('skips the first player on an opening skip', () => {
    expect(startWith('RS').turnSeat).toBe(1);
  });

  it('makes the first player choose the colour on an opening wild', () => {
    const table = startWith('W');
    expect(table.colourChoice).toBe(ALICE);
    expect(table.activeColour).toBeNull();
    const chosen = act(table, ALICE, { type: 'choose-colour', colour: 'blue' });
    expect(chosen.activeColour).toBe('blue');
    expect(chosen.turnSeat).toBe(0);
  });

  it('puts an opening wild draw four back into the deck and turns over another card', () => {
    const table = startWith('W4', TWO_PLAYERS, lastIndexRandom);
    expect(parseUnoCard(table.discardPile[0])?.kind).not.toBe('wild-draw-four');
    expect(table.drawPile).toContain('W4');
    expect(allCardsOf(table)).toHaveLength(CLASSIC_CARD_COUNT);
  });

  it('refuses a deck too small for the table', () => {
    const errorCode = errorCodeOf(() =>
      unoClassicEngine.startRound({
        round: 1,
        dealNumber: 1,
        decks: 1,
        seats: THREE_PLAYERS,
        randomBelow: zeroRandom,
        deckOrder: ['R1', 'R2'],
      })
    );
    expect(errorCode).toBe('NOT_ENOUGH_CARDS');
  });
});

describe('matching and turn order', () => {
  it('plays a card that matches by colour, number or symbol', () => {
    const byColour = act(makeTable({ [ALICE]: ['R9', 'G7'], [BOB]: ['G1'] }), ALICE, {
      type: 'play',
      card: 'R9',
    });
    expect(byColour.discardPile.at(-1)).toBe('R9');
    expect(byColour.turnSeat).toBe(1);

    const byNumber = act(makeTable({ [ALICE]: ['B5', 'G7'], [BOB]: ['G1'] }), ALICE, {
      type: 'play',
      card: 'B5',
    });
    expect(byNumber.activeColour).toBe('blue');

    const bySymbol = act(
      makeTable({ [ALICE]: ['RS', 'G7'], [BOB]: ['G1'] }, { discardPile: ['YS'], activeColour: 'yellow' }),
      ALICE,
      { type: 'play', card: 'RS' }
    );
    expect(bySymbol.lastEvent?.effects).toContain('matched-symbol');
  });

  it('refuses a card that matches nothing', () => {
    const table = makeTable({ [ALICE]: ['G7'], [BOB]: ['G1'] });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'G7' }))).toBe(
      'CARD_DOES_NOT_MATCH'
    );
  });

  it('refuses a move out of turn and a card not in hand', () => {
    const table = makeTable({ [ALICE]: ['R9'], [BOB]: ['R1'] });
    expect(errorCodeOf(() => act(table, BOB, { type: 'play', card: 'R1' }))).toBe('NOT_YOUR_TURN');
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'R3' }))).toBe(
      'CARD_NOT_IN_HAND'
    );
  });

  it('refuses a player who is not seated', () => {
    const table = makeTable({ [ALICE]: ['R9'], [BOB]: ['R1'] });
    expect(errorCodeOf(() => act(table, CAROL, { type: 'draw' }))).toBe('NOT_SEATED');
  });

  it('requires a colour for a wild and refuses one on a number', () => {
    const table = makeTable({ [ALICE]: ['W', 'R9'], [BOB]: ['G1'] });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'W' }))).toBe(
      'COLOUR_REQUIRED'
    );
    expect(
      errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'R9', colour: 'blue' }))
    ).toBe('COLOUR_NOT_ALLOWED');
  });

  it('makes the next player miss a turn on a skip', () => {
    const table = makeTable({ [ALICE]: ['RS', 'G7'], [BOB]: ['G1'], [CAROL]: ['G2'] });
    const after = act(table, ALICE, { type: 'play', card: 'RS' });
    expect(after.turnSeat).toBe(2);
    expect(after.lastEvent?.otherPlayerId).toBe(BOB);
  });

  it('flips direction on a reverse with three players', () => {
    const table = makeTable({ [ALICE]: ['RR', 'G7'], [BOB]: ['G1'], [CAROL]: ['G2'] });
    const after = act(table, ALICE, { type: 'play', card: 'RR' });
    expect(after.direction).toBe(-1);
    expect(after.turnSeat).toBe(2);
  });

  it('works like a skip on a reverse with two players', () => {
    const table = makeTable({ [ALICE]: ['RR', 'G7'], [BOB]: ['G1'] });
    const after = act(table, ALICE, { type: 'play', card: 'RR' });
    expect(after.turnSeat).toBe(0);
    expect(after.lastEvent?.effects).toEqual(expect.arrayContaining(['reverse', 'skip']));
  });

  it('takes the colour a wild names, even when it is the current colour', () => {
    const table = makeTable({ [ALICE]: ['W', 'G7'], [BOB]: ['G1'] });
    const after = act(table, ALICE, { type: 'play', card: 'W', colour: 'red' });
    expect(after.activeColour).toBe('red');
    expect(after.turnSeat).toBe(1);
  });
});

describe('draw two', () => {
  it('makes the next player draw two and lose the turn', () => {
    const table = makeTable({ [ALICE]: ['RD', 'G7'], [BOB]: ['G1'], [CAROL]: ['G2'] });
    const pending = act(table, ALICE, { type: 'play', card: 'RD' });
    expect(pending.penalty).toMatchObject({ targetId: BOB, amount: 2, source: 'draw-two' });
    expect(errorCodeOf(() => act(pending, BOB, { type: 'play', card: 'G1' }))).toBe(
      'MUST_TAKE_PENALTY'
    );
    const drawn = act(pending, BOB, { type: 'draw' });
    expect(drawn.hands[BOB]).toHaveLength(3);
    expect(drawn.penalty).toBeNull();
    expect(drawn.turnSeat).toBe(2);
  });

  it('lets the next player stack another draw two, which adds to the penalty', () => {
    const table = makeTable({ [ALICE]: ['RD', 'G7'], [BOB]: ['BD', 'G1'], [CAROL]: ['G2'] });
    const stacked = act(act(table, ALICE, { type: 'play', card: 'RD' }), BOB, {
      type: 'play',
      card: 'BD',
    });
    expect(stacked.penalty).toMatchObject({ targetId: CAROL, amount: 4 });
  });
});

describe('wild draw four', () => {
  it('is only legal to play with no card of the open colour', () => {
    const withRed = makeTable({ [ALICE]: ['W4', 'R3'], [BOB]: ['G1'] });
    const withoutRed = makeTable({ [ALICE]: ['W4', 'G3'], [BOB]: ['G1'] });
    expect(viewForUnoPlayer(classicUnoRules, withRed, ALICE).playable).toEqual(['R3']);
    expect(viewForUnoPlayer(classicUnoRules, withoutRed, ALICE).playable).toEqual(['W4']);
  });

  it('accepts a bluff, and a guilty challenge makes the bluffer draw four', () => {
    const table = makeTable({ [ALICE]: ['W4', 'R3', 'G7'], [BOB]: ['G1', 'G2'], [CAROL]: ['G4'] });
    const played = act(table, ALICE, { type: 'play', card: 'W4', colour: 'green' });
    expect(played.turnSeat).toBe(1);
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(challenged.hands[ALICE]).toHaveLength(2 + 4);
    expect(challenged.penalty).toBeNull();
    expect(challenged.turnSeat).toBe(1);
    expect(challenged.lastEvent?.effects).toContain('challenge-guilty');
  });

  it('makes an innocent challenger draw six and lose the turn', () => {
    const table = makeTable({ [ALICE]: ['W4', 'G7'], [BOB]: ['G1', 'G2'], [CAROL]: ['G4'] });
    const played = act(table, ALICE, { type: 'play', card: 'W4', colour: 'green' });
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(challenged.hands[BOB]).toHaveLength(2 + 6);
    expect(challenged.turnSeat).toBe(2);
    expect(challenged.lastEvent?.effects).toContain('challenge-innocent');
  });

  it('only lets the player under a challengeable card challenge it', () => {
    const table = makeTable({ [ALICE]: ['RD', 'G7'], [BOB]: ['G1'], [CAROL]: ['G2'] });
    const pending = act(table, ALICE, { type: 'play', card: 'RD' });
    expect(errorCodeOf(() => act(pending, BOB, { type: 'challenge' }))).toBe('NOTHING_TO_CHALLENGE');
  });
});

describe('drawing and playing or passing', () => {
  it('lets a drawn playable card be played, or passed, and nothing else', () => {
    const table = makeTable({ [ALICE]: ['G7', 'Y2'], [BOB]: ['G1'] }, { drawPile: ['R3', 'G8'] });
    const drew = act(table, ALICE, { type: 'draw' });
    expect(drew.drawn).toEqual({ playerId: ALICE, code: 'R3' });
    expect(errorCodeOf(() => act(drew, ALICE, { type: 'play', card: 'G7' }))).toBe(
      'DRAWN_CARD_ONLY'
    );
    const passed = act(drew, ALICE, { type: 'pass' });
    expect(passed.turnSeat).toBe(1);
    expect(passed.drawn).toBeNull();
  });

  it('passes the turn at once when the drawn card cannot be played', () => {
    const table = makeTable({ [ALICE]: ['G7', 'Y2'], [BOB]: ['G1'] }, { drawPile: ['B8', 'G8'] });
    const after = act(table, ALICE, { type: 'draw' });
    expect(after.turnSeat).toBe(1);
    expect(after.lastEvent?.effects).toContain('drew-unplayable');
    expect(after.hands[ALICE]).toContain('B8');
  });

  it('allows one draw per turn and refuses a pass with nothing drawn', () => {
    const table = makeTable({ [ALICE]: ['G7', 'Y2'], [BOB]: ['G1'] }, { drawPile: ['R3', 'R4'] });
    const drew = act(table, ALICE, { type: 'draw' });
    expect(errorCodeOf(() => act(drew, ALICE, { type: 'draw' }))).toBe('ALREADY_DRAWN');
    expect(errorCodeOf(() => act(table, ALICE, { type: 'pass' }))).toBe('NOTHING_TO_PASS');
  });

  it('reshuffles the discard pile under the open card when the draw pile runs out', () => {
    const table = makeTable(
      { [ALICE]: ['G7'], [BOB]: ['G1'] },
      { drawPile: [], discardPile: ['R1', 'R2', 'R3', 'G5'], activeColour: 'green' }
    );
    const after = act(table, ALICE, { type: 'draw' });
    expect(after.lastEvent?.effects).toContain('reshuffle');
    expect(after.discardPile).toEqual(['G5']);
    expect(allCardsOf(after)).toHaveLength(6);
  });
});

describe('UNO call and Caught', () => {
  it('marks a player who calls UNO when playing down to one card', () => {
    const table = makeTable({ [ALICE]: ['R9', 'G7'], [BOB]: ['G1'] });
    const after = act(table, ALICE, { type: 'play', card: 'R9', uno: true });
    expect(after.unoCalled).toContain(ALICE);
    expect(after.caughtWindow).toBeNull();
    expect(after.lastEvent?.effects).toContain('uno');
  });

  it('only accepts the UNO flag on a play that leaves one card', () => {
    const table = makeTable({ [ALICE]: ['R9', 'G7', 'B1'], [BOB]: ['G1'] });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'R9', uno: true }))).toBe(
      'UNO_NOT_LAST_CARD'
    );
  });

  it('opens a Caught window for the others when a player ends on one card without UNO', () => {
    const table = makeTable({ [ALICE]: ['R9', 'G7'], [BOB]: ['G1'] });
    const after = act(table, ALICE, { type: 'play', card: 'R9' });
    expect(after.caughtWindow).toEqual({ offenderId: ALICE });
    expect(after.lastEvent?.effects).toContain('uno-missed');
    expect(viewForUnoPlayer(classicUnoRules, after, BOB).options.canCatch).toBe(true);
    expect(viewForUnoPlayer(classicUnoRules, after, ALICE).options.canCatch).toBe(false);
  });

  it('makes the offender draw two when someone presses Caught first', () => {
    const table = makeTable({ [ALICE]: ['R9', 'G7'], [BOB]: ['G1', 'G2'] });
    const open = act(table, ALICE, { type: 'play', card: 'R9' });
    const caught = act(open, BOB, { type: 'catch' });
    expect(caught.hands[ALICE]).toHaveLength(1 + 2);
    expect(caught.caughtWindow).toBeNull();
    expect(caught.turnSeat).toBe(1);
    expect(caught.lastEvent?.effects).toContain('caught');
  });

  it('refuses a Caught press by the offender, or once the next player has acted', () => {
    const table = makeTable({ [ALICE]: ['R9', 'G7'], [BOB]: ['G1', 'G2'], [CAROL]: ['G4'] }, {
      seats: THREE_PLAYERS,
    });
    const open = act(table, ALICE, { type: 'play', card: 'R9' });
    expect(errorCodeOf(() => act(open, ALICE, { type: 'catch' }))).toBe('CANNOT_CATCH_OWN');
    const moved = act(open, BOB, { type: 'draw' });
    expect(errorCodeOf(() => act(moved, CAROL, { type: 'catch' }))).toBe('NOTHING_TO_CATCH');
  });

  it('does not open a Caught window when the player goes out', () => {
    const table = makeTable({ [ALICE]: ['R9'], [BOB]: ['G1'] });
    expect(act(table, ALICE, { type: 'play', card: 'R9' }).caughtWindow).toBeNull();
  });
});

describe('going out', () => {
  it('ends the round when a hand empties and scores the cards left in the others hands', () => {
    const table = makeTable({ [ALICE]: ['R9'], [BOB]: ['B7', 'Y2'], [CAROL]: ['W', 'W4'] }, {
      seats: THREE_PLAYERS,
    });
    expect(unoClassicEngine.roundScores(table)).toBeNull();
    const finished = act(table, ALICE, { type: 'play', card: 'R9' });
    expect(finished.winnerId).toBe(ALICE);
    expect(unoClassicEngine.roundScores(finished)).toEqual({
      enteredBy: ALICE,
      entries: [
        { playerId: ALICE, value: 0 },
        { playerId: BOB, value: 9 },
        { playerId: CAROL, value: 100 },
      ],
    });
  });

  it('makes the next player draw the penalty for a card that goes out', () => {
    const table = makeTable({ [ALICE]: ['RD'], [BOB]: ['B7', 'Y2'] });
    const finished = act(table, ALICE, { type: 'play', card: 'RD' });
    expect(finished.winnerId).toBe(ALICE);
    expect(finished.hands[BOB]).toHaveLength(4);
  });

  it('accepts no action after the round is over', () => {
    const finished = act(makeTable({ [ALICE]: ['R9'], [BOB]: ['G1'] }), ALICE, {
      type: 'play',
      card: 'R9',
    });
    expect(errorCodeOf(() => act(finished, BOB, { type: 'draw' }))).toBe('ROUND_OVER');
  });
});

describe('what each viewer may see', () => {
  const table = makeTable(
    { [ALICE]: ['R9', 'G7'], [BOB]: ['B8', 'Y6', 'W4'], [CAROL]: ['G3'] },
    { seats: THREE_PLAYERS, drawPile: ['Y0', 'G9'] }
  );

  it('sends a player their own hand and only card counts for the others', () => {
    const view = viewForUnoPlayer(classicUnoRules, table, ALICE);
    expect(view.hand).toEqual(['R9', 'G7']);
    expect(view.seats.map((seat) => seat.cardCount)).toEqual([2, 3, 1]);
    const serialised = JSON.stringify(view);
    expect(serialised).not.toContain('B8');
    expect(serialised).not.toContain('Y6');
    expect(serialised).not.toContain('W4');
    expect(serialised).not.toContain('G3');
  });

  it('never sends the draw pile, only its size', () => {
    const view = viewForUnoPlayer(classicUnoRules, table, ALICE);
    expect(view).not.toHaveProperty('drawPile');
    expect(view.drawPileCount).toBe(2);
    expect(JSON.stringify(view)).not.toContain('G9');
  });

  it('gives a spectator no hand and no actions', () => {
    const view = viewForUnoPlayer(classicUnoRules, table, null);
    expect(view.hand).toEqual([]);
    expect(view.playable).toEqual([]);
    expect(Object.values(view.options).every((flag) => flag === false)).toBe(true);
  });

  it('shows the drawn card only to the player who drew it', () => {
    const drew = act(
      makeTable({ [ALICE]: ['G7'], [BOB]: ['B8', 'Y6'] }, { drawPile: ['R3', 'R4'] }),
      ALICE,
      { type: 'draw' }
    );
    expect(viewForUnoPlayer(classicUnoRules, drew, ALICE).drawnCard).toBe('R3');
    expect(viewForUnoPlayer(classicUnoRules, drew, BOB).drawnCard).toBeNull();
  });

  it('reveals every hand only once the round is over', () => {
    expect(viewForUnoPlayer(classicUnoRules, table, ALICE).revealedHands).toBeNull();
    const finished = makeTable({ [ALICE]: ['R9'], [BOB]: ['B8'] }, { winnerId: ALICE });
    expect(viewForUnoPlayer(classicUnoRules, finished, BOB).revealedHands).toEqual({
      [ALICE]: ['R9'],
      [BOB]: ['B8'],
    });
  });
});

describe('a random game', () => {
  function chooseColour(random: RandomBelow): UnoColour {
    const colours: UnoColour[] = ['red', 'yellow', 'green', 'blue'];
    return colours[random(colours.length)];
  }

  function botMove(table: UnoTable, random: RandomBelow): { player: string; action: UnoAction } {
    const turnPlayer = table.seats[table.turnSeat];
    const view = viewForUnoPlayer(classicUnoRules, table, turnPlayer);
    const offender = table.caughtWindow?.offenderId;
    const catcher = table.seats.find((seat) => seat !== offender);
    if (offender && catcher && random(3) === 0) {
      return { player: catcher, action: { type: 'catch' } };
    }
    if (view.options.canChooseColour) {
      return { player: turnPlayer, action: { type: 'choose-colour', colour: chooseColour(random) } };
    }
    if (view.options.canChallenge && random(2) === 0) {
      return { player: turnPlayer, action: { type: 'challenge' } };
    }
    if (view.playable.length > 0 && random(4) !== 0) {
      const code = view.playable[random(view.playable.length)];
      const card = parseUnoCard(code);
      const wild = card?.colour === null;
      const leavesOne = view.seats.find((seat) => seat.playerId === turnPlayer)?.cardCount === 2;
      return {
        player: turnPlayer,
        action: {
          type: 'play',
          card: code,
          colour: wild ? chooseColour(random) : undefined,
          uno: leavesOne && random(2) === 0 ? true : undefined,
        },
      };
    }
    if (view.options.canPass) return { player: turnPlayer, action: { type: 'pass' } };
    return { player: turnPlayer, action: { type: 'draw' } };
  }

  it('conserves all 108 cards through 300 moves of random play', () => {
    const random = seededRandomBelow(20260609);
    let table = unoClassicEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: THREE_PLAYERS,
      randomBelow: random,
    }) as UnoTable;
    const effectsSeen = new Set<string>();
    for (let move = 0; move < 300 && table.winnerId === null; move += 1) {
      const { player, action } = botMove(table, random);
      table = act(table, player, action, random);
      table.lastEvent?.effects.forEach((effect) => effectsSeen.add(effect));
      expect(allCardsOf(table)).toHaveLength(CLASSIC_CARD_COUNT);
    }
    expect(table.moveCount).toBeGreaterThan(50);
    expect(effectsSeen.has('matched-colour')).toBe(true);
    expect(effectsSeen.has('wild-draw-four') || effectsSeen.has('draw-two')).toBe(true);
  });
});
