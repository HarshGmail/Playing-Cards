import { describe, expect, it } from 'vitest';
import {
  activeCoachStep,
  coachCardFor,
  dismissedDemoState,
  isDemoOffered,
  NO_DEMO_STATE,
  resetDemoState,
  roundNeedsRecording,
  startedDemoState,
  type LiveDemoState,
} from './demo';
import type { LiveCoachStep } from './engine';

const STEPS: LiveCoachStep[] = [
  { id: 'start', trigger: 'start', title: 'Start', body: 'Begin here' },
  { id: 'mine', trigger: 'turn-of:0', forPlayer: 'alice', title: 'Yours', body: 'Your go' },
  { id: 'after', trigger: 'after-action:put-down', title: 'After', body: 'Pick up' },
];

function demoWith(overrides: Partial<LiveDemoState> = {}): LiveDemoState {
  return { round: true, skipped: false, steps: STEPS, dismissedCoachIds: [], ...overrides };
}

describe('activeCoachStep', () => {
  it('shows a step only while its trigger is active', () => {
    expect(activeCoachStep(demoWith(), [], null)).toBeNull();
    expect(activeCoachStep(demoWith(), ['start'], null)?.id).toBe('start');
  });

  it('keeps a player-specific step to that player', () => {
    expect(activeCoachStep(demoWith(), ['turn-of:0'], 'bob')).toBeNull();
    expect(activeCoachStep(demoWith(), ['turn-of:0'], 'alice')?.id).toBe('mine');
  });

  it('moves past dismissed steps to the next one whose trigger is active', () => {
    const state = demoWith({ dismissedCoachIds: ['start'] });
    expect(activeCoachStep(state, ['start', 'after-action:put-down'], 'alice')?.id).toBe('after');
  });

  it('does not wait for an earlier step whose trigger has not fired', () => {
    expect(activeCoachStep(demoWith(), ['after-action:put-down'], null)?.id).toBe('after');
  });
});

describe('coachCardFor', () => {
  it('numbers the card against the whole demo', () => {
    expect(coachCardFor(demoWith(), ['after-action:put-down'], null)).toMatchObject({
      id: 'after',
      stepNumber: 3,
      totalSteps: 3,
    });
  });

  it('shows nothing outside a demo round', () => {
    expect(coachCardFor(demoWith({ round: false }), ['start'], null)).toBeNull();
  });
});

describe('roundNeedsRecording', () => {
  it('never asks for a recording when the round is a demo', () => {
    expect(roundNeedsRecording(true, false, demoWith())).toBe(false);
  });

  it('asks for a recording only for a finished real round that is not recorded yet', () => {
    expect(roundNeedsRecording(true, false, NO_DEMO_STATE)).toBe(true);
    expect(roundNeedsRecording(true, true, NO_DEMO_STATE)).toBe(false);
    expect(roundNeedsRecording(false, false, NO_DEMO_STATE)).toBe(false);
  });
});

describe('isDemoOffered', () => {
  const fresh = { hasScenario: true, hasTable: false, dealCount: 0, demo: NO_DEMO_STATE };

  it('is offered before the first deal when the game has a demo', () => {
    expect(isDemoOffered(fresh)).toBe(true);
  });

  it('is withdrawn once a table exists, a deal has happened, or the game has no demo', () => {
    expect(isDemoOffered({ ...fresh, hasScenario: false })).toBe(false);
    expect(isDemoOffered({ ...fresh, hasTable: true })).toBe(false);
    expect(isDemoOffered({ ...fresh, dealCount: 1 })).toBe(false);
  });

  it('stays hidden once skipped', () => {
    expect(isDemoOffered({ ...fresh, demo: { ...NO_DEMO_STATE, skipped: true } })).toBe(false);
  });
});

describe('demo state transitions', () => {
  it('starts a demo, dismisses cards and resets without forgetting a skip', () => {
    const started = startedDemoState(NO_DEMO_STATE, STEPS);
    expect(started).toEqual({ round: true, skipped: false, steps: STEPS, dismissedCoachIds: [] });
    expect(dismissedDemoState(started, 'start').dismissedCoachIds).toEqual(['start']);
    expect(resetDemoState({ ...started, skipped: true })).toEqual({
      ...NO_DEMO_STATE,
      skipped: true,
    });
  });
});
