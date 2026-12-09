import { describe, expect, it } from 'vitest';
import { activeCoachStep, NO_DEMO_STATE, type LiveDemoState } from '../../demo';
import { IllegalLiveActionError, type LiveCoachStep } from '../../engine';
import { applyLiarsAction } from './actions';
import { buildLiarsDeck } from './deck';
import { liarsEngine } from './engine';
import { liarsDemoDeckOrder, liarsDemoScenario } from './demoScenario';
import type { LiarsAction, LiarsTable } from './types';

const ALICE = 'alice';
const BOB = 'bob';
const VIEWERS = [ALICE, BOB];

const SCRIPT: Array<{ player: string; action: LiarsAction }> = [
  { player: ALICE, action: { type: 'play', card: 'LR9', faceDown: true, claim: 'R9' } },
  { player: BOB, action: { type: 'challenge' } },
  { player: BOB, action: { type: 'play', card: 'LY2', faceDown: true, claim: 'R2' } },
  { player: ALICE, action: { type: 'challenge' } },
  { player: ALICE, action: { type: 'play', card: 'R1' } },
  { player: BOB, action: { type: 'play', card: 'LBD', faceDown: true, claim: 'RD' } },
  { player: ALICE, action: { type: 'draw' } },
  { player: BOB, action: { type: 'play', card: 'WL', colour: 'green' } },
  { player: ALICE, action: { type: 'answer-wild-challenge', card: 'LG3' } },
  { player: BOB, action: { type: 'reveal-wild-challenge', target: ALICE } },
  { player: ALICE, action: { type: 'play', card: 'G7', swapWith: BOB } },
  { player: BOB, action: { type: 'play', card: 'G0' } },
  { player: ALICE, action: { type: 'play', card: 'G3' } },
  { player: BOB, action: { type: 'play', card: 'G9' } },
  { player: ALICE, action: { type: 'play', card: 'G5' } },
  { player: BOB, action: { type: 'play', card: 'G1' } },
  { player: ALICE, action: { type: 'play', card: 'G2', uno: true } },
];

const EXPECTED_STEP_ORDER = [
  'goal',
  'face-down',
  'challenge-truth',
  'challenge-lie',
  'face-up',
  'draw-two',
  'claim-stood',
  'wild-challenge',
  'wild-challenge-truth',
  'swap',
  'pass',
  'uno',
];

function neverShuffle(): number {
  throw new Error('a scripted deck must not be shuffled');
}

function scenarioFor(players: string[]) {
  const scenario = liarsDemoScenario(players);
  if (!scenario) throw new Error('expected a demo scenario');
  return scenario;
}

function playScript(): { table: LiarsTable; steps: LiveCoachStep[]; shown: string[] } {
  const scenario = scenarioFor(VIEWERS);
  let table = liarsEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: scenario.decks,
    seats: VIEWERS,
    randomBelow: neverShuffle,
    deckOrder: scenario.deckOrder,
  }) as LiarsTable;
  let demo: LiveDemoState = { ...NO_DEMO_STATE, round: true, steps: scenario.coachSteps };
  const shown: string[] = [];
  const showCoach = () => {
    for (const viewer of VIEWERS) {
      const triggers = liarsEngine.activeCoachTriggers?.(table) ?? [];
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
    table = applyLiarsAction(table, player, action, neverShuffle);
    showCoach();
  }
  return { table, steps: scenario.coachSteps, shown };
}

describe('liar\'s UNO demo scenario', () => {
  it('replays cleanly and shows the coach steps in the order the round plays out', () => {
    const { shown } = playScript();
    expect(shown).toEqual(EXPECTED_STEP_ORDER);
  });

  it('ends the scripted round on the UNO call with Alice holding one card', () => {
    const { table } = playScript();
    expect(table.hands[ALICE]).toEqual(['B1']);
    expect(table.unoCalled).toEqual([ALICE]);
    expect(table.winnerId).toBeNull();
    expect(table.claim).toBeNull();
    expect(table.wildChallenge).toBeNull();
  });

  it('opens the first coach card with the goal sentence', () => {
    const [goal] = scenarioFor(VIEWERS).coachSteps;
    expect(goal.id).toBe('goal');
    expect(goal.body.startsWith('Get rid of all your cards first.')).toBe(true);
  });

  it('gives the scripted cards to the first two seats', () => {
    const table = liarsEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: VIEWERS,
      randomBelow: neverShuffle,
      deckOrder: scenarioFor(VIEWERS).deckOrder,
    }) as LiarsTable;
    expect(table.hands[ALICE]).toEqual(['LR9', 'R1', 'LG3', 'G7', 'G0', 'G5', 'G2']);
    expect(table.hands[BOB]).toEqual(['LY2', 'LBD', 'WL', 'G9', 'G1', 'Y4', 'Y3']);
    expect(table.discardPile).toEqual(['R4']);
  });

  it('declines table sizes outside two to six players', () => {
    expect(liarsDemoScenario(['solo'])).toBeNull();
    expect(liarsDemoScenario(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBeNull();
  });

  it('deals every card of the 112-card deck exactly once for every table size it supports', () => {
    const sorted = [...buildLiarsDeck()].sort();
    for (let count = 2; count <= 6; count += 1) {
      const names = Array.from({ length: count }, (_, index) => `p${index}`);
      expect([...liarsDemoDeckOrder(count)].sort()).toEqual(sorted);
      expect(liarsDemoScenario(names)?.deckOrder.length).toBe(112);
    }
  });

  it('refuses further moves once the scripted round is over', () => {
    const { table } = playScript();
    expect(() =>
      applyLiarsAction(table, ALICE, { type: 'draw' }, neverShuffle)
    ).toThrow(IllegalLiveActionError);
  });
});
