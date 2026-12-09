import { describe, expect, it } from 'vitest';
import { activeCoachStep, NO_DEMO_STATE, type LiveDemoState } from '../../demo';
import { IllegalLiveActionError, type LiveCoachStep } from '../../engine';
import { parseUnoCard } from '../core/cards';
import { activeFaceOf } from '../core/faces';
import { applyUnoAction } from '../core/actions';
import type { UnoAction, UnoTable } from '../core/types';
import { buildFlipDeck } from './deck';
import { unoFlipEngine } from './engine';
import { flipDemoDeckOrder, flipDemoScenario } from './demoScenario';
import { unoFlipRules } from './rules';
import { flipCardPoints } from './scoring';
import { viewForFlipPlayer } from './view';

const ALICE = 'alice';
const BOB = 'bob';
const VIEWERS = [ALICE, BOB];
const SCRIPT: Array<{ player: string; action: UnoAction }> = [
  { player: ALICE, action: { type: 'play', card: 'RI' } },
  { player: BOB, action: { type: 'draw' } },
  { player: ALICE, action: { type: 'play', card: 'RR' } },
  { player: ALICE, action: { type: 'play', card: 'RK' } },
  { player: BOB, action: { type: 'draw' } },
  { player: ALICE, action: { type: 'play', card: 'PV' } },
  { player: BOB, action: { type: 'draw' } },
  { player: ALICE, action: { type: 'play', card: 'PE' } },
  { player: ALICE, action: { type: 'play', card: 'P4', uno: true } },
  { player: BOB, action: { type: 'play', card: 'WD', colour: 'teal' } },
  { player: ALICE, action: { type: 'challenge' } },
  { player: ALICE, action: { type: 'play', card: 'TK' } },
];
const EXPECTED_STEP_ORDER = [
  'two-sides',
  'your-turn',
  'draw-one',
  'reverse',
  'flip',
  'nothing-to-play',
  'draw-five',
  'skip-everyone',
  'uno',
  'wild-draw-color',
  'challenge',
  'went-out',
];

function neverShuffle(): number {
  throw new Error('a scripted deck must not be shuffled');
}

function scenarioFor(players: string[]) {
  const scenario = flipDemoScenario(players);
  if (!scenario) throw new Error('expected a demo scenario');
  return scenario;
}

interface PlayedDemo {
  table: UnoTable;
  shown: string[];
  afterDrawByBob: UnoTable;
}

function playScript(): PlayedDemo {
  const scenario = scenarioFor(VIEWERS);
  let table = unoFlipEngine.startRound({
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
      const triggers = unoFlipEngine.activeCoachTriggers?.(table) ?? [];
      let step = activeCoachStep(demo, triggers, viewer);
      while (step) {
        shown.push(step.id);
        demo = { ...demo, dismissedCoachIds: [...demo.dismissedCoachIds, step.id] };
        step = activeCoachStep(demo, triggers, viewer);
      }
    }
  };
  showCoach();
  let afterDrawByBob: UnoTable | null = null;
  for (const [index, { player, action }] of SCRIPT.entries()) {
    table = applyUnoAction(unoFlipRules, table, player, action, neverShuffle);
    if (index === 4) afterDrawByBob = table;
    showCoach();
  }
  return { table, shown, afterDrawByBob: afterDrawByBob as UnoTable };
}

describe('UNO Flip demo scenario', () => {
  it('replays the scripted round and shows every coach step in order', () => {
    expect(playScript().shown).toEqual(EXPECTED_STEP_ORDER);
  });

  it('ends with Alice out, and Bob scored on the Light Side the round ended on', () => {
    const { table } = playScript();
    expect(table.winnerId).toBe(ALICE);
    expect(table.side).toBe('light');
    expect(unoFlipEngine.roundScores(table)?.entries[0]).toEqual({ playerId: ALICE, value: 0 });
    const bobScore = unoFlipEngine.roundScores(table)?.entries[1].value;
    expect(bobScore).toBe(
      table.hands[BOB].reduce((total, code) => total + lightPointsOf(code), 0)
    );
  });

  it('shows the Dark Side in play between the first and second flips', () => {
    const scenario = scenarioFor(VIEWERS);
    const table = unoFlipEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: scenario.decks,
      seats: VIEWERS,
      randomBelow: neverShuffle,
      deckOrder: scenario.deckOrder,
    }) as UnoTable;
    const afterFirstFlip = SCRIPT.slice(0, 4).reduce(
      (current, { player, action }) => applyUnoAction(unoFlipRules, current, player, action, neverShuffle),
      table
    );
    expect(afterFirstFlip.side).toBe('dark');
    expect(afterFirstFlip.activeColour).toBe('pink');
  });

  it('lets Alice see Bob\'s Light Sides but never the Dark Side of the card he just drew', () => {
    const { afterDrawByBob } = playScript();
    const aliceView = viewForFlipPlayer(afterDrawByBob, ALICE);
    const bobSeat = aliceView.seats.find((seat) => seat.playerId === BOB);
    expect(bobSeat?.visibleFaces).toContain('G9');
    expect(JSON.stringify(aliceView)).not.toContain('"O9"');
  });

  it('gives the scripted cards to the first two seats', () => {
    const table = unoFlipEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: VIEWERS,
      randomBelow: neverShuffle,
      deckOrder: scenarioFor(VIEWERS).deckOrder,
    }) as UnoTable;
    expect(table.hands[ALICE]).toEqual([
      'RI/PV',
      'RR/PR',
      'RK/PK',
      'RI/PV',
      'RS/PE',
      'YK/TK',
      'R4/P4',
    ]);
    expect(table.discardPile).toEqual(['R5/P5']);
    expect(table.side).toBe('light');
  });

  it('declines table sizes outside two to six players', () => {
    expect(flipDemoScenario(['solo'])).toBeNull();
    expect(flipDemoScenario(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBeNull();
  });

  it('deals a complete deck of 112 double-sided cards for every table size it supports', () => {
    const sorted = [...buildFlipDeck()].sort();
    for (let count = 2; count <= 6; count += 1) {
      expect([...flipDemoDeckOrder(count)].sort()).toEqual(sorted);
    }
  });

  it('refuses further moves once the scripted round has ended', () => {
    const { table } = playScript();
    expect(() =>
      applyUnoAction(unoFlipRules, table, ALICE, { type: 'draw' }, neverShuffle)
    ).toThrow(IllegalLiveActionError);
  });

  it('keeps every step readable as a coach card with a title and body', () => {
    const steps: LiveCoachStep[] = scenarioFor(VIEWERS).coachSteps;
    for (const step of steps) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.body.length).toBeGreaterThan(20);
    }
  });
});

function lightPointsOf(storedCode: string): number {
  const card = parseUnoCard(activeFaceOf(storedCode, 'light'));
  return card ? flipCardPoints(card, 'light') : 0;
}
