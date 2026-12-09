import { describe, expect, it } from 'vitest';
import { activeCoachStep, type LiveDemoState } from '../../demo';
import type { RandomBelow } from '@/lib/cards/shuffle';
import type { LiveCoachStep } from '../../engine';
import type { UnoAction } from '../core/types';
import { applyNoMercyAction } from './actions';
import { buildNoMercyDeck } from './deck';
import { unoNoMercyEngine } from './engine';
import { noMercyDemoDeckOrder, noMercyDemoScenario } from './demoScenario';
import { startNoMercyRound } from './start';
import type { NoMercyTable } from './types';

const ALICE = 'alice';
const BOB = 'bob';
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;
const FULL_DECK_SIZE = 168;
const zeroRandom: RandomBelow = () => 0;

const SCRIPT: Array<{ player: string; action: UnoAction; coachId: string | null }> = [
  { player: ALICE, action: { type: 'play', card: 'R7', target: BOB }, coachId: 'seven-swap' },
  { player: BOB, action: { type: 'play', card: 'R0' }, coachId: 'zero-pass' },
  { player: ALICE, action: { type: 'play', card: 'RA' }, coachId: 'discard-all' },
  { player: BOB, action: { type: 'play', card: 'RE' }, coachId: 'skip-everyone' },
  { player: BOB, action: { type: 'play', card: 'WC' }, coachId: 'roulette' },
  { player: ALICE, action: { type: 'name-colour', colour: 'blue' }, coachId: 'roulette-hit' },
  { player: BOB, action: { type: 'play', card: 'BD' }, coachId: null },
  { player: ALICE, action: { type: 'play', card: 'YF' }, coachId: 'stack' },
  { player: BOB, action: { type: 'play', card: 'W6', colour: 'green' }, coachId: 'stack' },
  { player: ALICE, action: { type: 'play', card: 'W10', colour: 'red' }, coachId: 'stack' },
  { player: BOB, action: { type: 'draw' }, coachId: 'mercy' },
];

function sortedCopy(codes: string[]): string[] {
  return [...codes].sort();
}

function allCardsOf(table: NoMercyTable): string[] {
  return [
    ...Object.values(table.hands).flat(),
    ...table.drawPile,
    ...table.discardPile,
    ...table.setAside,
  ];
}

function coachIdAfter(table: NoMercyTable, viewerId: string): string | null {
  const state: LiveDemoState = {
    round: true,
    skipped: false,
    steps: noMercyDemoScenario([ALICE, BOB])?.coachSteps ?? [],
    dismissedCoachIds: [],
  };
  const step: LiveCoachStep | null = activeCoachStep(
    state,
    unoNoMercyEngine.activeCoachTriggers?.(table) ?? [],
    viewerId
  );
  return step?.id ?? null;
}

describe('UNO No Mercy demo scenario', () => {
  it('is offered for two to six players only', () => {
    expect(noMercyDemoScenario(['a'])).toBeNull();
    expect(noMercyDemoScenario(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBeNull();
    for (let count = MIN_PLAYERS; count <= MAX_PLAYERS; count += 1) {
      const playerIds = Array.from({ length: count }, (_, index) => `p${index}`);
      expect(noMercyDemoScenario(playerIds)).not.toBeNull();
    }
  });

  it('holds every card of a full deck exactly once, for two to six players', () => {
    const fullDeck = sortedCopy(buildNoMercyDeck());
    for (let count = MIN_PLAYERS; count <= MAX_PLAYERS; count += 1) {
      const order = noMercyDemoDeckOrder(count);
      expect(order).toHaveLength(FULL_DECK_SIZE);
      expect(sortedCopy(order)).toEqual(fullDeck);
    }
  });

  it('opens on a number card and deals the scripted hands to the first two seats', () => {
    const table = startNoMercyRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: [ALICE, BOB],
      randomBelow: zeroRandom,
      deckOrder: noMercyDemoDeckOrder(2),
    });
    expect(table.discardPile).toEqual(['R3']);
    expect(table.hands[ALICE]).toEqual(['R7', 'R0', 'RA', 'R4', 'R6', 'Y2', 'G9']);
    expect(table.hands[BOB]).toEqual(['RE', 'WC', 'BD', 'W6', 'B5', 'Y8', 'G3']);
  });

  it('walks through each case in order and ends with the Mercy rule deciding the round', () => {
    const scenario = noMercyDemoScenario([ALICE, BOB]);
    if (!scenario) throw new Error('the two-player demo must exist');
    let table = startNoMercyRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: [ALICE, BOB],
      randomBelow: zeroRandom,
      deckOrder: scenario.deckOrder,
    });
    expect(coachIdAfter(table, ALICE)).toBe('goal');

    for (const step of SCRIPT) {
      expect(table.winnerId).toBeNull();
      expect(table.seats[table.turnSeat]).toBe(table.colourChoice ?? step.player);
      table = applyNoMercyAction(table, step.player, step.action, zeroRandom);
      expect(coachIdAfter(table, ALICE)).toBe(step.coachId);
    }

    expect(table.winnerId).toBe(ALICE);
    expect(Object.keys(table.eliminated)).toEqual([BOB]);
    expect(unoNoMercyEngine.isRoundOver(table)).toBe(true);
    const scores = unoNoMercyEngine.roundScores(table);
    expect(scores?.enteredBy).toBe(ALICE);
    expect(scores?.entries.find((entry) => entry.playerId === ALICE)?.value).toBe(0);
    expect(scores?.entries.find((entry) => entry.playerId === BOB)?.value).toBeGreaterThan(0);
    expect(sortedCopy(allCardsOf(table))).toEqual(sortedCopy(buildNoMercyDeck()));
  });

  it('shows the stacking penalty growing to 22 cards before the Mercy rule fires', () => {
    const scenario = noMercyDemoScenario([ALICE, BOB]);
    if (!scenario) throw new Error('the two-player demo must exist');
    let table = startNoMercyRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: [ALICE, BOB],
      randomBelow: zeroRandom,
      deckOrder: scenario.deckOrder,
    });
    const totals: number[] = [];
    for (const step of SCRIPT.slice(0, -1)) {
      table = applyNoMercyAction(table, step.player, step.action, zeroRandom);
      if (table.penalty) totals.push(table.penalty.amount);
    }
    expect(totals.slice(-4)).toEqual([2, 6, 12, 22]);
  });
});
