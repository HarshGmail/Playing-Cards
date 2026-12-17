import { describe, expect, it } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { legalActionsFor } from './legalActions';
import { IllegalLiveActionError, type LiveGameEngine } from './engine';
import { leastCountEngine } from './leastCount/engine';
import { turnPlayerOf } from './leastCount/rules';
import { leastShowdownEngine } from './leastShowdown/engine';
import { activeFaceOf } from './uno/core/faces';
import { sideOf } from './uno/core/table';
import type { UnoTable } from './uno/core/types';
import { unoClassicEngine } from './uno/classic/engine';
import { unoFlipEngine } from './uno/flip/engine';
import { liarsEngine } from './uno/liars/engine';
import type { LiarsSpectatorView, LiarsTable } from './uno/liars/types';
import { unoNoMercyEngine } from './uno/noMercy/engine';
import { UPCOMING_DECK_CARDS, upcomingCardsOf } from './spectatorView';

const SEATS = ['alice', 'bob', 'carol'];
const SPECTATOR_KEY = 'allHands';
const SPECTATOR_ONLY_KEYS = [SPECTATOR_KEY, 'upcomingCards', 'openFaceDown'];
const OUTSIDER = 'outsider';
const SENTINEL_PREFIX = 'DECK-SENTINEL-';

function seededRandomBelow(seed: number): RandomBelow {
  let state = seed >>> 0;
  return (exclusiveMax: number) => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state % exclusiveMax;
  };
}

function neverShuffle(): number {
  throw new Error('a viewer who cannot act must not reach a shuffle');
}

function quoted(code: string): string {
  return `"${code}"`;
}

function withoutSpectatorKeys(view: object): object {
  return Object.fromEntries(Object.entries(view).filter(([key]) => !SPECTATOR_ONLY_KEYS.includes(key)));
}

function uniformHandsOf(table: UnoTable): Record<string, string[]> {
  return Object.fromEntries(table.seats.map((seat) => [seat, [...(table.hands[seat] ?? [])]]));
}

function activeHandsOf(table: UnoTable): Record<string, string[]> {
  const side = sideOf(table);
  return Object.fromEntries(
    table.seats.map((seat) => [seat, (table.hands[seat] ?? []).map((code) => activeFaceOf(code, side))])
  );
}

function sentinelsFor(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${SENTINEL_PREFIX}${index}`);
}

interface SpectatorCase<TTable, TAction, TView> {
  name: string;
  engine: LiveGameEngine<TTable, TAction, TView>;
  start(seats: string[]): TTable;
  deck(table: TTable): string[];
  withDeck(table: TTable, deck: string[]): TTable;
  expectedHands(table: TTable): Record<string, string[]>;
  expectedUpcoming(table: TTable): string[];
  outsiderAction: TAction;
}

function runSpectatorSuite<TTable, TAction, TView>(suite: SpectatorCase<TTable, TAction, TView>) {
  describe(suite.name, () => {
    const table = suite.start(SEATS);
    const viewForSpectator = suite.engine.viewForSpectator;
    if (!viewForSpectator) throw new Error(`${suite.name} has no spectator view`);
    const view = viewForSpectator(table);
    const serialized = JSON.stringify(view);
    const deck = suite.deck(table);
    const hiddenDeck = [...deck.slice(0, UPCOMING_DECK_CARDS), ...sentinelsFor(deck.length - UPCOMING_DECK_CARDS)];

    it('gives the spectator every seat hand, in the codes a seat sees for its own hand', () => {
      const expected = suite.expectedHands(table);
      expect(view.allHands).toEqual(expected);
      for (const hand of Object.values(expected)) {
        for (const code of hand) expect(serialized).toContain(quoted(code));
      }
    });

    it('gives the next five closed cards, in the order they will be drawn', () => {
      expect(view.upcomingCards).toEqual(suite.expectedUpcoming(table));
      expect(view.upcomingCards).toHaveLength(UPCOMING_DECK_CARDS);
    });

    it('is the public player view for nobody, plus the spectator-only keys and nothing else', () => {
      expect(withoutSpectatorKeys(view)).toEqual(suite.engine.viewForPlayer(table, null));
    });

    it('does not depend on the order of the closed deck beyond the upcoming cards', () => {
      const reordered = [...deck.slice(0, UPCOMING_DECK_CARDS), ...deck.slice(UPCOMING_DECK_CARDS).reverse()];
      expect(viewForSpectator(suite.withDeck(table, reordered))).toEqual(view);
    });

    it('never sends a closed card beyond the upcoming five', () => {
      const withSentinels = viewForSpectator(suite.withDeck(table, hiddenDeck));
      expect(JSON.stringify(withSentinels)).not.toContain(SENTINEL_PREFIX);
    });

    it('never sends a stored two-sided code', () => {
      expect(serialized).not.toContain('/');
    });

    it('never gives a seated player allHands or the upcoming cards', () => {
      const seatView = suite.engine.viewForPlayer(table, SEATS[0]);
      expect(seatView).not.toHaveProperty(SPECTATOR_KEY);
      expect(seatView).not.toHaveProperty('upcomingCards');
      expect(suite.engine.viewForPlayer(table, null)).not.toHaveProperty('upcomingCards');
    });

    it('refuses an action from a viewer who is not seated', () => {
      expect(() => suite.engine.applyAction(table, OUTSIDER, suite.outsiderAction, neverShuffle)).toThrow(
        IllegalLiveActionError
      );
    });
  });
}

function unoCase<TTable extends UnoTable, TAction, TView>(
  name: string,
  engine: LiveGameEngine<TTable, TAction, TView>,
  start: (seats: string[]) => TTable,
  expectedHands: (table: TTable) => Record<string, string[]>,
  outsiderAction: TAction
): SpectatorCase<TTable, TAction, TView> {
  return {
    name,
    engine,
    start,
    deck: (table) => table.drawPile,
    withDeck: (table, drawPile) => ({ ...table, drawPile }),
    expectedHands,
    expectedUpcoming: (table) => upcomingCardsOf(table.drawPile).map((code) => activeFaceOf(code, sideOf(table))),
    outsiderAction,
  };
}

runSpectatorSuite({
  name: 'Least Showdown',
  engine: leastShowdownEngine,
  start: (seats) =>
    leastShowdownEngine.startRound({ round: 1, dealNumber: 1, decks: 1, seats, randomBelow: seededRandomBelow(7) }),
  deck: (table) => table.closedDeck,
  withDeck: (table, closedDeck) => ({ ...table, closedDeck }),
  expectedHands: (table) => Object.fromEntries(table.seats.map((seat) => [seat, [...table.hands[seat]]])),
  expectedUpcoming: (table) => upcomingCardsOf(table.closedDeck),
  outsiderAction: { type: 'show' },
});

runSpectatorSuite({
  name: 'Least Count',
  engine: leastCountEngine,
  start: (seats) =>
    leastCountEngine.startRound({ round: 1, dealNumber: 1, decks: 1, seats, randomBelow: seededRandomBelow(11) }),
  deck: (table) => table.closedDeck,
  withDeck: (table, closedDeck) => ({ ...table, closedDeck }),
  expectedHands: (table) => Object.fromEntries(table.seats.map((seat) => [seat, [...table.hands[seat]]])),
  expectedUpcoming: (table) => upcomingCardsOf(table.closedDeck),
  outsiderAction: { type: 'show' },
});

runSpectatorSuite(
  unoCase(
    'UNO classic',
    unoClassicEngine,
    (seats) => unoClassicEngine.startRound({ round: 1, dealNumber: 1, decks: 1, seats, randomBelow: seededRandomBelow(3) }),
    uniformHandsOf,
    { type: 'draw' }
  )
);

runSpectatorSuite(
  unoCase(
    'UNO No Mercy',
    unoNoMercyEngine,
    (seats) => unoNoMercyEngine.startRound({ round: 1, dealNumber: 1, decks: 1, seats, randomBelow: seededRandomBelow(5) }),
    uniformHandsOf,
    { type: 'draw' }
  )
);

runSpectatorSuite(
  unoCase(
    'UNO Flip',
    unoFlipEngine,
    (seats) => unoFlipEngine.startRound({ round: 1, dealNumber: 1, decks: 1, seats, randomBelow: seededRandomBelow(9) }),
    activeHandsOf,
    { type: 'draw' }
  )
);

runSpectatorSuite(
  unoCase(
    "Liar's UNO",
    liarsEngine,
    (seats) => liarsEngine.startRound({ round: 1, dealNumber: 1, decks: 1, seats, randomBelow: seededRandomBelow(13) }),
    uniformHandsOf,
    { type: 'draw' }
  )
);

describe('upcoming cards are the cards the next closed draw takes', () => {
  it('gives the Least Count drawer the first upcoming card', () => {
    const table = leastCountEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: SEATS,
      randomBelow: seededRandomBelow(21),
    });
    const [upcoming] = leastCountEngine.viewForSpectator!(table).upcomingCards;
    const turnPlayer = turnPlayerOf(table);
    const drawn = leastCountEngine.applyAction(table, turnPlayer, { type: 'draw', from: 'closed' }, neverShuffle);
    expect(drawn.hands[turnPlayer]).toContain(upcoming);
  });

  it('gives the UNO drawer the first upcoming card', () => {
    const table = unoClassicEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: SEATS,
      randomBelow: seededRandomBelow(23),
    }) as UnoTable;
    const [upcoming] = unoClassicEngine.viewForSpectator!(table).upcomingCards;
    const turnPlayer = table.seats[table.turnSeat];
    const drawn = unoClassicEngine.applyAction(table, turnPlayer, { type: 'draw' }, neverShuffle);
    expect(drawn.hands[turnPlayer]).toContain(upcoming);
  });

  it('gives the Least Showdown put-down-and-pick player the first upcoming card', () => {
    const table = leastShowdownEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: SEATS,
      randomBelow: seededRandomBelow(29),
    });
    const [upcoming] = leastShowdownEngine.viewForSpectator!(table).upcomingCards;
    const turnPlayer = table.seats[table.turnSeat];
    const closedPick = legalActionsFor(leastShowdownEngine, table, turnPlayer).find(
      (action) => action.type === 'put-down' && action.pick === 'closed'
    );
    if (!closedPick) throw new Error('expected a legal put-down that picks from the closed deck');
    const picked = leastShowdownEngine.applyAction(table, turnPlayer, closedPick, neverShuffle);
    expect(picked.hands[turnPlayer]).toContain(upcoming);
  });
});

describe("Liar's UNO face-down identity", () => {
  const BLUFFER = SEATS[0];

  function bluffTable(): LiarsTable {
    const seeded = liarsEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: SEATS,
      randomBelow: seededRandomBelow(17),
    });
    return {
      ...seeded,
      hands: { ...seeded.hands, [BLUFFER]: ['R3', 'G7'] },
      discardPile: ['R5'],
      openFace: 'R5',
      openHidden: false,
      activeColour: 'red',
      drawn: null,
      penalty: null,
      colourChoice: null,
      claim: null,
      wildChallenge: null,
      caughtWindow: null,
      turnSeat: 0,
    };
  }

  it('shows the claim on the open card and the real card to the spectator, marked face-down', () => {
    const played = liarsEngine.applyAction(
      bluffTable(),
      BLUFFER,
      { type: 'play', card: 'R3', faceDown: true, claim: 'R8' },
      neverShuffle
    );
    const view = liarsEngine.viewForSpectator!(played) as LiarsSpectatorView;
    expect(view.openCard).toBe('R8');
    expect(view.openFaceDown).toEqual({ claimedCode: 'R8', actualCode: 'R3' });
    expect(JSON.stringify(liarsEngine.viewForPlayer(played, SEATS[1]))).not.toContain('"R3"');
  });

  it('marks no face-down card while the open card is face up', () => {
    expect((liarsEngine.viewForSpectator!(bluffTable()) as LiarsSpectatorView).openFaceDown).toBeNull();
  });
});
