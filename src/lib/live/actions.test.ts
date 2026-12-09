import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveGameStore } from './service';

const service = vi.hoisted(() => ({
  dealLiveRound: vi.fn(async () => 'dealt'),
  cancelLiveRound: vi.fn(async () => 'cancelled'),
  startLiveDemo: vi.fn(async () => 'demo-started'),
  skipLiveDemo: vi.fn(async () => 'demo-skipped'),
  endLiveDemo: vi.fn(async () => 'demo-ended'),
  dismissCoachStep: vi.fn(async () => 'coach-dismissed'),
  playLiveMove: vi.fn(async () => 'played'),
}));

vi.mock('./service', () => service);

const { runLiveAction } = await import('./actions');

const STORE = { engine: {} } as unknown as LiveGameStore;
const MATCH_ID = '64b000000000000000000001';
const USER_ID = 'a'.repeat(24);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('runLiveAction', () => {
  it('routes deal and cancel to the round lifecycle', async () => {
    expect(await runLiveAction(STORE, MATCH_ID, USER_ID, { action: 'deal', version: 3 })).toBe(
      'dealt'
    );
    expect(service.dealLiveRound).toHaveBeenCalledWith(STORE, {
      matchId: MATCH_ID,
      userId: USER_ID,
      expectedVersion: 3,
    });

    expect(await runLiveAction(STORE, MATCH_ID, USER_ID, { action: 'cancel', version: 4 })).toBe(
      'cancelled'
    );
    expect(service.cancelLiveRound).toHaveBeenCalledWith(STORE, {
      matchId: MATCH_ID,
      userId: USER_ID,
      expectedVersion: 4,
    });
  });

  it('routes each demo action to its own handler', async () => {
    await runLiveAction(STORE, MATCH_ID, USER_ID, { action: 'start-demo', version: 0 });
    await runLiveAction(STORE, MATCH_ID, USER_ID, { action: 'skip-demo', version: 0 });
    await runLiveAction(STORE, MATCH_ID, USER_ID, { action: 'end-demo', version: 5 });

    expect(service.startLiveDemo).toHaveBeenCalledWith(
      STORE,
      expect.objectContaining({ expectedVersion: 0 })
    );
    expect(service.skipLiveDemo).toHaveBeenCalledWith(
      STORE,
      expect.objectContaining({ expectedVersion: 0 })
    );
    expect(service.endLiveDemo).toHaveBeenCalledWith(
      STORE,
      expect.objectContaining({ expectedVersion: 5 })
    );
  });

  it('passes the dismissed coach step id through', async () => {
    await runLiveAction(STORE, MATCH_ID, USER_ID, {
      action: 'dismiss-coach',
      version: 7,
      stepId: 'joker',
    });
    expect(service.dismissCoachStep).toHaveBeenCalledWith(STORE, {
      matchId: MATCH_ID,
      userId: USER_ID,
      expectedVersion: 7,
      stepId: 'joker',
    });
  });

  it('hands a game move to the service unparsed, for the engine to validate', async () => {
    const move = { type: 'show' };
    await runLiveAction(STORE, MATCH_ID, USER_ID, { action: 'play', version: 2, move });
    expect(service.playLiveMove).toHaveBeenCalledWith(STORE, {
      matchId: MATCH_ID,
      userId: USER_ID,
      expectedVersion: 2,
      move,
    });
  });
});
