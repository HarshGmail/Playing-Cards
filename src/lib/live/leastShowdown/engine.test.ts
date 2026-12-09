import { describe, expect, it } from 'vitest';
import { buildShoe } from '@/lib/cards/showdownCards';
import { IllegalLiveActionError } from '../engine';
import { leastShowdownDemoScenario } from './demoScenario';
import { leastShowdownActionSchema, leastShowdownEngine } from './engine';

const PLAYERS = ['alice', 'bob'];

function neverShuffle(): number {
  throw new Error('a scripted deck must not be shuffled');
}

function playersOf(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `player-${index}`);
}

function errorCodeOf(action: () => unknown): string | null {
  try {
    action();
    return null;
  } catch (err) {
    return err instanceof IllegalLiveActionError ? err.code : null;
  }
}

function startDemoTable(players: string[] = PLAYERS) {
  const scenario = leastShowdownDemoScenario(players);
  if (!scenario) throw new Error('expected a demo scenario');
  return leastShowdownEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: scenario.decks,
    seats: players,
    randomBelow: neverShuffle,
    deckOrder: scenario.deckOrder,
  });
}

describe('leastShowdownDemoScenario', () => {
  it('scripts one full deck for every table size it supports', () => {
    for (let count = 2; count <= 7; count += 1) {
      const scenario = leastShowdownDemoScenario(playersOf(count));
      expect(scenario?.decks).toBe(1);
      expect([...(scenario?.deckOrder ?? [])].sort()).toEqual([...buildShoe(1)].sort());
    }
  });

  it('declines table sizes it cannot script', () => {
    expect(leastShowdownDemoScenario(playersOf(1))).toBeNull();
    expect(leastShowdownDemoScenario(playersOf(8))).toBeNull();
  });

  it('gives the first player a coach card that asks for the Jack', () => {
    const scenario = leastShowdownDemoScenario(PLAYERS);
    const yourTurn = scenario?.coachSteps.find((step) => step.id === 'your-turn');
    expect(yourTurn).toMatchObject({ trigger: 'turn-of:0', forPlayer: 'alice' });
  });

  it('gives every coach step a unique id', () => {
    const ids = leastShowdownDemoScenario(PLAYERS)?.coachSteps.map((step) => step.id) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('leastShowdownEngine demo table', () => {
  it('deals the scripted hands in the scripted order without shuffling', () => {
    const table = startDemoTable();
    expect(table.hands.alice).toContain('JS.0');
    expect(table.hands.bob).toContain('JD.0');
    expect(table.jokerCard).toBe('TH.0');
    expect(table.openPile).toEqual(['4S.0']);
    expect(table.turnSeat).toBe(0);
  });

  it('reports the start and first-turn triggers for the coach', () => {
    const triggers = leastShowdownEngine.activeCoachTriggers?.(startDemoTable()) ?? [];
    expect(triggers).toEqual(expect.arrayContaining(['start', 'turn-of:0']));
  });

  it('refuses a scripted deck that cannot cover the table', () => {
    const tooShort = buildShoe(1).slice(0, 10);
    const attempt = () =>
      leastShowdownEngine.startRound({
        round: 1,
        dealNumber: 1,
        decks: 1,
        seats: PLAYERS,
        randomBelow: neverShuffle,
        deckOrder: tooShort,
      });
    expect(errorCodeOf(attempt)).toBe('NOT_ENOUGH_CARDS');
  });

  it('turns an out-of-turn move into a typed illegal action', () => {
    const table = startDemoTable();
    const attempt = () =>
      leastShowdownEngine.applyAction(table, 'bob', { type: 'show' }, neverShuffle);
    expect(errorCodeOf(attempt)).toBe('NOT_YOUR_TURN');
  });

  it('hides every hand from a spectator', () => {
    const view = leastShowdownEngine.viewForPlayer(startDemoTable(), null);
    expect(view.myHand).toBeNull();
    expect(view.canShow).toBe(false);
    expect(view.seats.every((seat) => seat.cardCount === 7)).toBe(true);
  });

  it('scores nothing until the round is shown, then scores everyone', () => {
    const table = startDemoTable();
    expect(leastShowdownEngine.isRoundOver(table)).toBe(false);
    expect(leastShowdownEngine.roundScores(table)).toBeNull();

    const shown = leastShowdownEngine.applyAction(table, 'alice', { type: 'show' }, neverShuffle);
    const result = leastShowdownEngine.roundScores(shown);
    expect(leastShowdownEngine.isRoundOver(shown)).toBe(true);
    expect(result?.enteredBy).toBe('alice');
    expect(result?.entries.map((entry) => entry.playerId).sort()).toEqual(PLAYERS);
  });

  it('validates actions with the zod schema', () => {
    expect(
      leastShowdownActionSchema.safeParse({ type: 'put-down', discard: ['JS.0'], pick: 'open' })
        .success
    ).toBe(true);
    expect(leastShowdownActionSchema.safeParse({ type: 'pass' }).success).toBe(false);
  });
});
