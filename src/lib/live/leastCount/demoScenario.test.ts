import { describe, expect, it } from 'vitest';
import { pureRunsIn, shoeFor } from './rules';
import {
  coachCardFor,
  dismissedDemoState,
  NO_DEMO_STATE,
  startedDemoState,
  type LiveDemoState,
} from '../demo';
import { startLeastCountRound } from './deal';
import { leastCountDemoScenario } from './demoScenario';
import { leastCountEngine } from './engine';
import type { LeastCountMove } from './moves';
import type { LeastCountTable } from './table';

const RUN_OF_HEARTS = ['5H.0', '6H.0', '7H.0', '8H.0'];

function playersOf(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `player-${index}`);
}

function startDemo(playerIds: string[]) {
  const scenario = leastCountDemoScenario(playerIds);
  if (!scenario) throw new Error('expected a demo scenario');
  const table = startLeastCountRound({
    round: 1,
    dealNumber: 1,
    decks: scenario.decks,
    seats: playerIds,
    randomBelow: () => {
      throw new Error('a scripted deck must not be shuffled');
    },
    deckOrder: scenario.deckOrder,
  });
  return { table, steps: scenario.coachSteps };
}

function play(table: LeastCountTable, playerId: string, move: LeastCountMove): LeastCountTable {
  return leastCountEngine.applyAction(table, playerId, move, () => 0);
}

function takeBlindTurn(table: LeastCountTable, playerId: string): LeastCountTable {
  const drawn = play(table, playerId, { type: 'draw', from: 'closed' });
  const [heldRun] = pureRunsIn(drawn.hands[playerId]);
  const laid = heldRun ? play(drawn, playerId, { type: 'lay-run', cards: heldRun }) : drawn;
  return play(laid, playerId, { type: 'discard', card: laid.hands[playerId][0] });
}

describe('leastCountDemoScenario', () => {
  it('scripts one full pair of decks for two to four players', () => {
    for (const count of [2, 3, 4]) {
      const scenario = leastCountDemoScenario(playersOf(count));
      expect(scenario?.decks).toBe(2);
      expect([...(scenario?.deckOrder ?? [])].sort()).toEqual([...shoeFor()].sort());
    }
  });

  it('declines table sizes outside two to four players', () => {
    expect(leastCountDemoScenario(playersOf(1))).toBeNull();
    expect(leastCountDemoScenario(playersOf(5))).toBeNull();
  });

  it('gives every coach step a unique id', () => {
    const ids = leastCountDemoScenario(playersOf(2))?.coachSteps.map((step) => step.id) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('starts with the goal of the game for everyone', () => {
    const [first] = playersOf(2);
    const { table, steps } = startDemo(playersOf(2));
    const demo: LiveDemoState = startedDemoState(NO_DEMO_STATE, steps);
    const card = coachCardFor(demo, leastCountEngine.activeCoachTriggers?.(table) ?? [], first);
    expect(card).toMatchObject({ id: 'goal', stepNumber: 1 });
  });
});

describe('the scripted demo round', () => {
  for (const count of [2, 3, 4]) {
    it(`walks every coach step with ${count} players`, () => {
      const players = playersOf(count);
      const [first, second] = players;
      let { table, steps } = startDemo(players);
      let demo: LiveDemoState = startedDemoState(NO_DEMO_STATE, steps);

      const expectCoach = (viewer: string, stepId: string) => {
        const triggers = leastCountEngine.activeCoachTriggers?.(table) ?? [];
        const card = coachCardFor(demo, triggers, viewer);
        expect(card?.id).toBe(stepId);
        demo = dismissedDemoState(demo, stepId);
      };

      expectCoach(first, 'goal');
      expectCoach(first, 'your-turn');

      table = play(table, first, { type: 'draw', from: 'open' });
      expectCoach(first, 'open-pick');
      expectCoach(first, 'lay-sequence');

      table = play(table, first, { type: 'lay-run', cards: RUN_OF_HEARTS });
      expectCoach(first, 'discard');

      table = play(table, first, { type: 'discard', card: 'AC.0' });
      expectCoach(first, 'tiplu');

      expectCoach(second, 'blind-draw');
      table = play(table, second, { type: 'draw', from: 'closed' });
      expectCoach(second, 'blind-card');
      table = play(table, second, { type: 'discard', card: table.hands[second][0] });

      for (const playerId of players.slice(2)) {
        table = takeBlindTurn(table, playerId);
      }

      expect(table.turnSeat).toBe(0);
      expect(table.hands[first]).toHaveLength(9);
      expect(leastCountEngine.viewForPlayer(table, first).canShow).toBe(true);
      expectCoach(first, 'sequence-group');
      expectCoach(first, 'set-group');
      expectCoach(first, 'wild-group');
      expectCoach(first, 'show');

      table = play(table, first, { type: 'show' });
      expectCoach(second, 'scoring');
      expect(leastCountEngine.roundScores(table)?.entries).toContainEqual({
        playerId: first,
        value: 0,
      });
    });
  }
});
