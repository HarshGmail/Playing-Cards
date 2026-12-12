import { describe, expect, it } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { actionKeyOf, MAX_CANDIDATE_ACTIONS, uniqueCandidates } from './candidates';
import type { LiveGameEngine } from './engine';
import { legalActionsFor } from './legalActions';
import { leastShowdownEngine } from './leastShowdown/engine';
import { unoClassicEngine } from './uno/classic/engine';
import type { UnoAction } from './uno/core/types';

const ALICE = 'alice';
const BOB = 'bob';
const CAROL = 'carol';
const SHOWDOWN_SEATS = [ALICE, BOB, CAROL];
const UNO_SEATS = [ALICE, BOB];
const LIGHT_COLOURS = ['blue', 'green', 'red', 'yellow'];

function seededRandomBelow(seed: number): RandomBelow {
  let state = seed >>> 0;
  return (exclusiveMax) => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state % exclusiveMax;
  };
}

function showdownTable() {
  return leastShowdownEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats: SHOWDOWN_SEATS,
    randomBelow: seededRandomBelow(3),
  });
}

function unoTable() {
  return unoClassicEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats: UNO_SEATS,
    randomBelow: seededRandomBelow(5),
  });
}

function everyLegalActionApplies<TTable, TAction, TView>(
  engine: LiveGameEngine<TTable, TAction, TView>,
  table: TTable,
  viewerId: string
): TAction[] {
  const legal = legalActionsFor(engine, table, viewerId);
  for (const action of legal) {
    expect(() =>
      engine.applyAction(structuredClone(table), viewerId, action, seededRandomBelow(11))
    ).not.toThrow();
  }
  return legal;
}

function everyRejectedCandidateThrows<TTable, TAction, TView>(
  engine: LiveGameEngine<TTable, TAction, TView>,
  table: TTable,
  viewerId: string
) {
  const legalKeys = new Set(legalActionsFor(engine, table, viewerId).map(actionKeyOf));
  const rejected = (engine.candidateActions?.(table, viewerId) ?? []).filter(
    (action) => !legalKeys.has(actionKeyOf(action))
  );
  expect(rejected.length).toBeGreaterThan(0);
  for (const action of rejected) {
    expect(() =>
      engine.applyAction(structuredClone(table), viewerId, action, seededRandomBelow(11))
    ).toThrow();
  }
}

describe('Least Showdown legal actions', () => {
  it('offers show and put-downs to the player on turn, and every one applies', () => {
    const table = showdownTable();
    const legal = everyLegalActionApplies(leastShowdownEngine, table, ALICE);

    expect(legal).toContainEqual({ type: 'show' });
    expect(legal.some((action) => action.type === 'put-down')).toBe(true);
  });

  it('offers every candidate, because each one follows the engine rule', () => {
    const table = showdownTable();
    const candidateKeys = (leastShowdownEngine.candidateActions?.(table, ALICE) ?? []).map(
      actionKeyOf
    );
    const legalKeys = legalActionsFor(leastShowdownEngine, table, ALICE).map(actionKeyOf);
    expect(legalKeys).toEqual(candidateKeys);
  });

  it('offers nothing to a player who is not on turn', () => {
    expect(legalActionsFor(leastShowdownEngine, showdownTable(), BOB)).toEqual([]);
  });

  it('offers nothing once the round is revealed', () => {
    const table = showdownTable();
    const revealed = leastShowdownEngine.applyAction(table, ALICE, { type: 'show' }, seededRandomBelow(1));

    expect(leastShowdownEngine.isRoundOver(revealed)).toBe(true);
    expect(legalActionsFor(leastShowdownEngine, revealed, ALICE)).toEqual([]);
  });

  it('stays within the candidate cap', () => {
    expect(leastShowdownEngine.candidateActions?.(showdownTable(), ALICE).length ?? 0).toBeLessThanOrEqual(
      MAX_CANDIDATE_ACTIONS
    );
  });

  it('leaves the stored table untouched by the dry run', () => {
    const table = showdownTable();
    const before = JSON.stringify(table);
    legalActionsFor(leastShowdownEngine, table, ALICE);

    expect(JSON.stringify(table)).toBe(before);
  });
});

describe('UNO classic legal actions', () => {
  it('offers draw and plays on the opening turn, and every one applies', () => {
    const legal = everyLegalActionApplies(unoClassicEngine, unoTable(), ALICE);

    expect(legal).toContainEqual({ type: 'draw' });
    expect(legal.some((action) => action.type === 'play')).toBe(true);
  });

  it('excludes every candidate the engine would reject', () => {
    everyRejectedCandidateThrows(unoClassicEngine, unoTable(), ALICE);
  });

  it('offers only the four light colours while a colour choice is pending', () => {
    const table = { ...unoTable(), colourChoice: ALICE, activeColour: null };
    const legal = everyLegalActionApplies(unoClassicEngine, table, ALICE) as UnoAction[];

    expect(legal.every((action) => action.type === 'choose-colour')).toBe(true);
    expect(legal.map((action) => (action.type === 'choose-colour' ? action.colour : '')).sort()).toEqual(
      LIGHT_COLOURS
    );
  });

  it('offers catch only to a player other than the offender while the window is open', () => {
    const table = { ...unoTable(), caughtWindow: { offenderId: BOB } };

    expect(legalActionsFor(unoClassicEngine, table, ALICE)).toContainEqual({ type: 'catch' });
    expect(legalActionsFor(unoClassicEngine, table, BOB)).not.toContainEqual({ type: 'catch' });
  });

  it('stays within the candidate cap', () => {
    expect(legalActionsFor(unoClassicEngine, unoTable(), ALICE).length).toBeLessThanOrEqual(
      MAX_CANDIDATE_ACTIONS
    );
  });
});

describe('legalActionsFor', () => {
  it('returns nothing for an engine without candidateActions', () => {
    const engineWithoutCandidates = { ...unoClassicEngine, candidateActions: undefined };

    expect(legalActionsFor(engineWithoutCandidates, unoTable(), ALICE)).toEqual([]);
  });

  it('caps a long candidate list at the limit', () => {
    const fakeEngine = {
      candidateActions: () => Array.from({ length: MAX_CANDIDATE_ACTIONS + 50 }, (_, index) => ({ index })),
      applyAction: () => ({}),
    } as unknown as LiveGameEngine<object, { index: number }, object>;

    expect(legalActionsFor(fakeEngine, {}, ALICE)).toHaveLength(MAX_CANDIDATE_ACTIONS);
  });

  it('drops candidates that differ only in key order', () => {
    const unique = uniqueCandidates([
      { type: 'play', card: 'R7' },
      { card: 'R7', type: 'play' },
    ]);

    expect(unique).toHaveLength(1);
  });
});
