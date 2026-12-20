import { afterEach, describe, expect, it } from 'vitest';
import {
  hasChangeListeners,
  publishMatchChange,
  publishUserChange,
  subscribeToChanges,
} from './bus';
import type { RealtimeChange } from './protocol';

describe('realtime bus', () => {
  const unsubscribers: Array<() => void> = [];

  afterEach(() => {
    for (const unsubscribe of unsubscribers.splice(0)) unsubscribe();
  });

  it('publishes without throwing when nothing listens', () => {
    expect(hasChangeListeners()).toBe(false);
    expect(() => publishMatchChange('m1', ['live'])).not.toThrow();
    expect(() => publishUserChange('u1', ['notifications'])).not.toThrow();
  });

  it('delivers match and user changes to a listener', () => {
    const received: RealtimeChange[] = [];
    unsubscribers.push(subscribeToChanges((change) => received.push(change)));
    publishMatchChange('m1', ['rounds', 'match']);
    publishUserChange('u1', ['invites']);
    expect(received).toEqual([
      { scope: 'match', matchId: 'm1', topics: ['rounds', 'match'] },
      { scope: 'user', userId: 'u1', topics: ['invites'] },
    ]);
  });

  it('ignores an empty topic list', () => {
    const received: RealtimeChange[] = [];
    unsubscribers.push(subscribeToChanges((change) => received.push(change)));
    publishMatchChange('m1', []);
    expect(received).toEqual([]);
  });

  it('stops delivering after unsubscribe', () => {
    const received: RealtimeChange[] = [];
    const unsubscribe = subscribeToChanges((change) => received.push(change));
    unsubscribe();
    publishMatchChange('m1', ['live']);
    expect(received).toEqual([]);
    expect(hasChangeListeners()).toBe(false);
  });

  it('keeps the write alive when a listener throws', () => {
    unsubscribers.push(
      subscribeToChanges(() => {
        throw new Error('listener failed');
      })
    );
    expect(() => publishMatchChange('m1', ['live'])).not.toThrow();
  });

  it('keeps one emitter on globalThis so bundled routes and server.mjs share it', () => {
    unsubscribers.push(subscribeToChanges(() => undefined));
    expect((globalThis as { __playingCardsBus?: unknown }).__playingCardsBus).toBeDefined();
  });
});
