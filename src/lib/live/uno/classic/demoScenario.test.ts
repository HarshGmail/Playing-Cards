import { describe, expect, it } from 'vitest';
import { activeCoachStep, NO_DEMO_STATE, type LiveDemoState } from '../../demo';
import { IllegalLiveActionError, type LiveCoachStep } from '../../engine';
import { applyUnoAction } from '../core/actions';
import type { UnoAction, UnoTable } from '../core/types';
import { buildClassicDeck } from './deck';
import { unoClassicEngine } from './engine';
import { classicDemoDeckOrder, classicDemoScenario } from './demoScenario';
import { classicUnoRules } from './rules';

const ALICE = 'alice';
const BOB = 'bob';
const SCRIPT: Array<{ player: string; action: UnoAction }> = [
  { player: ALICE, action: { type: 'play', card: 'R9' } },
  { player: BOB, action: { type: 'play', card: 'B9' } },
  { player: ALICE, action: { type: 'play', card: 'BS' } },
  { player: ALICE, action: { type: 'play', card: 'BR' } },
  { player: ALICE, action: { type: 'play', card: 'BD' } },
  { player: BOB, action: { type: 'draw' } },
  { player: ALICE, action: { type: 'draw' } },
  { player: ALICE, action: { type: 'play', card: 'W4', colour: 'yellow' } },
  { player: BOB, action: { type: 'draw' } },
  { player: ALICE, action: { type: 'play', card: 'Y3' } },
  { player: BOB, action: { type: 'play', card: 'Y2' } },
  { player: ALICE, action: { type: 'play', card: 'R2' } },
  { player: BOB, action: { type: 'catch' } },
  { player: BOB, action: { type: 'play', card: 'W', colour: 'red' } },
  { player: ALICE, action: { type: 'play', card: 'R4' } },
  { player: BOB, action: { type: 'play', card: 'R1' } },
  { player: ALICE, action: { type: 'play', card: 'G1', uno: true } },
  { player: BOB, action: { type: 'draw' } },
  { player: ALICE, action: { type: 'play', card: 'G3' } },
];
const EXPECTED_STEP_ORDER = [
  'goal',
  'match-colour',
  'match-number',
  'skip',
  'reverse',
  'draw-two',
  'drew-playable',
  'wild',
  'wild-draw-four',
  'caught-open',
  'caught-done',
  'uno-call',
  'drew-unplayable',
  'went-out',
];
const VIEWERS = [ALICE, BOB];

function neverShuffle(): number {
  throw new Error('a scripted deck must not be shuffled');
}

function scenarioFor(players: string[]) {
  const scenario = classicDemoScenario(players);
  if (!scenario) throw new Error('expected a demo scenario');
  return scenario;
}

function playScript(): { table: UnoTable; steps: LiveCoachStep[]; shown: string[] } {
  const scenario = scenarioFor(VIEWERS);
  let table = unoClassicEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: scenario.decks,
    seats: VIEWERS,
    randomBelow: neverShuffle,
    deckOrder: scenario.deckOrder,
  }) as UnoTable;
  let demo: LiveDemoState = { ...NO_DEMO_STATE, round: true, steps: scenario.coachSteps };
  const shown: string[] = [];
  const showCoach = () => {
    for (const viewer of VIEWERS) {
      const triggers = unoClassicEngine.activeCoachTriggers?.(table) ?? [];
      let step = activeCoachStep(demo, triggers, viewer);
      while (step) {
        shown.push(step.id);
        demo = { ...demo, dismissedCoachIds: [...demo.dismissedCoachIds, step.id] };
        step = activeCoachStep(demo, triggers, viewer);
      }
    }
  };
  showCoach();
  for (const { player, action } of SCRIPT) {
    table = applyUnoAction(classicUnoRules, table, player, action, neverShuffle);
    showCoach();
  }
  return { table, steps: scenario.coachSteps, shown };
}

describe('classic demo scenario', () => {
  it('replays cleanly and shows every coach step in the order the round plays out', () => {
    const { shown } = playScript();
    expect(shown).toEqual(EXPECTED_STEP_ORDER);
  });

  it('ends the scripted round with Alice out and Bob holding the points', () => {
    const { table } = playScript();
    expect(table.winnerId).toBe(ALICE);
    expect(unoClassicEngine.roundScores(table)?.entries).toEqual([
      { playerId: ALICE, value: 0 },
      { playerId: BOB, value: 59 },
    ]);
  });

  it('opens the first coach card with the goal sentence', () => {
    const [goal] = scenarioFor(VIEWERS).coachSteps;
    expect(goal.id).toBe('goal');
    expect(goal.body.startsWith('Your goal: get rid of all your cards first.')).toBe(true);
  });

  it('gives the scripted cards to the first two seats', () => {
    const table = unoClassicEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: VIEWERS,
      randomBelow: neverShuffle,
      deckOrder: scenarioFor(VIEWERS).deckOrder,
    }) as UnoTable;
    expect(table.hands[ALICE]).toEqual(['R9', 'BS', 'BR', 'BD', 'Y3', 'G1', 'R2']);
    expect(table.hands[BOB]).toEqual(['B9', 'Y2', 'W', 'R1', 'B4', 'Y7', 'R8']);
    expect(table.discardPile).toEqual(['R5']);
  });

  it('declines table sizes outside two to six players', () => {
    expect(classicDemoScenario(['solo'])).toBeNull();
    expect(classicDemoScenario(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBeNull();
  });

  it('deals a complete deck of 108 cards for every table size it supports', () => {
    const sorted = [...buildClassicDeck()].sort();
    for (let count = 2; count <= 6; count += 1) {
      expect([...classicDemoDeckOrder(count)].sort()).toEqual(sorted);
    }
  });

  it('refuses further moves once the scripted round has ended', () => {
    const { table } = playScript();
    expect(() =>
      applyUnoAction(classicUnoRules, table, ALICE, { type: 'draw' }, neverShuffle)
    ).toThrow(IllegalLiveActionError);
  });
});
