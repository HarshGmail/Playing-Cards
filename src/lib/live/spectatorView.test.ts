import { describe, expect, it, vi } from 'vitest';
import type { AnyLiveGameEngine } from './engine';
import {
  chooseViewKind,
  seatHandsOf,
  tableViewFor,
  UPCOMING_DECK_CARDS,
  upcomingCardsOf,
  type LiveViewer,
} from './spectatorView';

const DESIGNATED_WITH_HANDS_ON: LiveViewer = { userId: 'dana', isDesignatedSpectator: true, spectatorsSeeHands: true };
const DESIGNATED_WITH_HANDS_OFF: LiveViewer = { ...DESIGNATED_WITH_HANDS_ON, spectatorsSeeHands: false };
const SEAT_WITH_HANDS_ON: LiveViewer = { userId: 'alice', isDesignatedSpectator: false, spectatorsSeeHands: true };

function fakeEngine(withSpectatorView: boolean) {
  const viewForPlayer = vi.fn((_table: unknown, viewerId: string | null) => ({ kind: 'player', viewerId }));
  const viewForSpectator = vi.fn((_table: unknown) => ({ kind: 'spectator', allHands: {} }));
  const engine = withSpectatorView ? { viewForPlayer, viewForSpectator } : { viewForPlayer };
  return { engine: engine as unknown as AnyLiveGameEngine, viewForPlayer, viewForSpectator };
}

describe('chooseViewKind', () => {
  it('gives the spectator view only to a designated spectator while the setting is on', () => {
    expect(chooseViewKind(DESIGNATED_WITH_HANDS_ON)).toBe('spectator');
  });

  it('keeps the player view for a designated spectator while the setting is off', () => {
    expect(chooseViewKind(DESIGNATED_WITH_HANDS_OFF)).toBe('player');
  });

  it('keeps the player view for everyone who is not a designated spectator', () => {
    expect(chooseViewKind(SEAT_WITH_HANDS_ON)).toBe('player');
  });
});

describe('tableViewFor', () => {
  it('asks the engine for the spectator view of a designated spectator while the setting is on', () => {
    const { engine, viewForSpectator, viewForPlayer } = fakeEngine(true);
    expect(tableViewFor(engine, { table: 1 }, DESIGNATED_WITH_HANDS_ON)).toEqual({ kind: 'spectator', allHands: {} });
    expect(viewForSpectator).toHaveBeenCalledWith({ table: 1 });
    expect(viewForPlayer).not.toHaveBeenCalled();
  });

  it('gives a designated spectator the player view while the setting is off', () => {
    const { engine, viewForSpectator, viewForPlayer } = fakeEngine(true);
    expect(tableViewFor(engine, { table: 1 }, DESIGNATED_WITH_HANDS_OFF)).toEqual({ kind: 'player', viewerId: 'dana' });
    expect(viewForPlayer).toHaveBeenCalledWith({ table: 1 }, 'dana');
    expect(viewForSpectator).not.toHaveBeenCalled();
  });

  it('keeps the player view, for the viewer, for a seat', () => {
    const { engine, viewForSpectator, viewForPlayer } = fakeEngine(true);
    expect(tableViewFor(engine, { table: 1 }, SEAT_WITH_HANDS_ON)).toEqual({ kind: 'player', viewerId: 'alice' });
    expect(viewForPlayer).toHaveBeenCalledWith({ table: 1 }, 'alice');
    expect(viewForSpectator).not.toHaveBeenCalled();
  });

  it('falls back to the player view when the engine has no spectator view', () => {
    const { engine, viewForPlayer } = fakeEngine(false);
    expect(tableViewFor(engine, { table: 1 }, DESIGNATED_WITH_HANDS_ON)).toEqual({ kind: 'player', viewerId: 'dana' });
    expect(viewForPlayer).toHaveBeenCalledWith({ table: 1 }, 'dana');
  });
});

describe('upcomingCardsOf', () => {
  it('takes the cards in draw order from the top of the closed deck', () => {
    const deck = Array.from({ length: UPCOMING_DECK_CARDS + 3 }, (_, index) => `C${index}`);
    expect(upcomingCardsOf(deck)).toEqual(deck.slice(0, UPCOMING_DECK_CARDS));
  });

  it('returns fewer cards when the closed deck is nearly empty', () => {
    expect(upcomingCardsOf(['7H', '8H'])).toEqual(['7H', '8H']);
    expect(upcomingCardsOf([])).toEqual([]);
  });
});

describe('seatHandsOf', () => {
  it('copies each seat hand in seat order', () => {
    const hands: Record<string, string[]> = { alice: ['R1'], bob: ['G2', 'B3'] };
    const copied = seatHandsOf(['bob', 'alice'], (playerId) => hands[playerId]);
    expect(copied).toEqual({ bob: ['G2', 'B3'], alice: ['R1'] });
    expect(copied.bob).not.toBe(hands.bob);
  });
});
