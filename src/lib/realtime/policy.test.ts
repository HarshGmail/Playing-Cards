import { describe, expect, it } from 'vitest';
import {
  REALTIME_POLL_INTERVAL_MS,
  RECONNECT_BASE_MS,
  RECONNECT_MAX_MS,
  reconnectDelayMs,
  refetchIntervalWhileConnected,
} from './policy';

describe('realtime connection policy', () => {
  it('backs off exponentially and never waits longer than the cap', () => {
    expect(reconnectDelayMs(0, () => 1)).toBe(RECONNECT_BASE_MS);
    expect(reconnectDelayMs(1, () => 1)).toBe(RECONNECT_BASE_MS * 2);
    expect(reconnectDelayMs(50, () => 1)).toBe(RECONNECT_MAX_MS);
  });

  it('keeps the jittered delay between half and all of the ceiling', () => {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const ceiling = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** attempt);
      expect(reconnectDelayMs(attempt, () => 0)).toBeGreaterThanOrEqual(Math.floor(ceiling / 2));
      expect(reconnectDelayMs(attempt, () => 0.999)).toBeLessThanOrEqual(ceiling);
    }
  });

  it('slows polling to the realtime interval only while connected', () => {
    expect(refetchIntervalWhileConnected(true, 5_000)).toBe(REALTIME_POLL_INTERVAL_MS);
    expect(refetchIntervalWhileConnected(false, 5_000)).toBe(5_000);
  });
});
