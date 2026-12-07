import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TABLE_FALLBACK_POLL_MS,
  TABLE_SAFETY_RECHECK_MS,
  waitForTableChange,
  type TableChangeHandlers,
  type Unsubscribe,
} from './onlineTableWait';

const KNOWN_VERSION = 4;
const TIMEOUT_MS = 8_000;

function fakeSubscription() {
  const unsubscribe = vi.fn(async () => {});
  let handlers: TableChangeHandlers | undefined;
  const subscribe = vi.fn(async (received: TableChangeHandlers): Promise<Unsubscribe> => {
    handlers = received;
    return unsubscribe;
  });
  return {
    subscribe,
    unsubscribe,
    handlers: () => handlers as TableChangeHandlers,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('waitForTableChange', () => {
  it('returns changed straight away when the stored version already moved on', async () => {
    const subscription = fakeSubscription();
    const readVersion = vi.fn(async () => KNOWN_VERSION + 1);

    const outcome = await waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: subscription.subscribe,
      timeoutMs: TIMEOUT_MS,
    });

    expect(outcome).toBe('changed');
    expect(subscription.unsubscribe).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('subscribes before it reads the version, so a write in between is not missed', async () => {
    const calls: string[] = [];
    const unsubscribe = vi.fn(async () => {});
    const readVersion = vi.fn(async () => {
      calls.push('read');
      return KNOWN_VERSION + 1;
    });

    await waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: async () => {
        calls.push('subscribe');
        return unsubscribe;
      },
      timeoutMs: TIMEOUT_MS,
    });

    expect(calls).toEqual(['subscribe', 'read']);
  });

  it('resolves changed when the change stream fires during the wait', async () => {
    const subscription = fakeSubscription();
    const readVersion = vi.fn(async () => KNOWN_VERSION);

    const pending = waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: subscription.subscribe,
      timeoutMs: TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(1_000);
    subscription.handlers().onChange();

    await expect(pending).resolves.toBe('changed');
    expect(subscription.unsubscribe).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resolves timeout when nothing changes before the deadline', async () => {
    const subscription = fakeSubscription();
    const readVersion = vi.fn(async () => KNOWN_VERSION);

    const pending = waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: subscription.subscribe,
      timeoutMs: TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);

    await expect(pending).resolves.toBe('timeout');
    expect(subscription.unsubscribe).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('always unsubscribes when reading the version throws', async () => {
    const subscription = fakeSubscription();
    const readVersion = vi.fn(async () => {
      throw new Error('database unavailable');
    });

    await expect(
      waitForTableChange({
        knownVersion: KNOWN_VERSION,
        readVersion,
        subscribe: subscription.subscribe,
        timeoutMs: TIMEOUT_MS,
      })
    ).rejects.toThrow('database unavailable');

    expect(subscription.unsubscribe).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('falls back to polling the version when subscribing throws', async () => {
    const unsubscribe = vi.fn(async () => {});
    const readVersion = vi
      .fn<[], Promise<number>>()
      .mockResolvedValueOnce(KNOWN_VERSION)
      .mockResolvedValue(KNOWN_VERSION + 1);

    const pending = waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: async () => {
        throw new Error('change streams unavailable');
      },
      timeoutMs: TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(TABLE_FALLBACK_POLL_MS);

    await expect(pending).resolves.toBe('changed');
    expect(readVersion).toHaveBeenCalledTimes(2);
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('falls back to polling the version when the stream reports a failure', async () => {
    const unsubscribe = vi.fn(async () => {});
    const readVersion = vi
      .fn<[], Promise<number>>()
      .mockResolvedValueOnce(KNOWN_VERSION)
      .mockResolvedValue(KNOWN_VERSION + 2);

    const pending = waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: async (handlers) => {
        handlers.onFailure(new Error('stream closed'));
        return unsubscribe;
      },
      timeoutMs: TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(TABLE_FALLBACK_POLL_MS);

    await expect(pending).resolves.toBe('changed');
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps waiting through transient read failures while polling', async () => {
    const readVersion = vi
      .fn<[], Promise<number>>()
      .mockResolvedValueOnce(KNOWN_VERSION)
      .mockRejectedValueOnce(new Error('blip'))
      .mockResolvedValue(KNOWN_VERSION + 1);

    const pending = waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: async (handlers) => {
        handlers.onFailure(new Error('stream closed'));
        return async () => {};
      },
      timeoutMs: TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(TABLE_FALLBACK_POLL_MS * 2);

    await expect(pending).resolves.toBe('changed');
  });

  it('ignores a stream failure that arrives after the wait has finished', async () => {
    const subscription = fakeSubscription();
    const readVersion = vi.fn(async () => KNOWN_VERSION + 1);

    await waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: subscription.subscribe,
      timeoutMs: TIMEOUT_MS,
    });
    subscription.handlers().onFailure(new Error('late'));

    expect(vi.getTimerCount()).toBe(0);
  });

  it('resolves changed at the first safety recheck when a silent stream misses the write', async () => {
    const subscription = fakeSubscription();
    const CHANGE_AT_MS = 1_500;
    let storedVersion = KNOWN_VERSION;
    const readVersion = vi.fn(async () => storedVersion);
    const settled = vi.fn();

    const pending = waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: subscription.subscribe,
      timeoutMs: TIMEOUT_MS,
    });
    pending.then(settled);

    await vi.advanceTimersByTimeAsync(CHANGE_AT_MS);
    storedVersion = KNOWN_VERSION + 1;
    await vi.advanceTimersByTimeAsync(2 * TABLE_SAFETY_RECHECK_MS - CHANGE_AT_MS - 1);
    expect(settled).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBe('changed');
    expect(settled).toHaveBeenCalledOnce();
    expect(subscription.unsubscribe).toHaveBeenCalledOnce();

    const readsAtResolve = readVersion.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5 * TABLE_SAFETY_RECHECK_MS);
    expect(readVersion).toHaveBeenCalledTimes(readsAtResolve);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops rechecking the version once the wait times out', async () => {
    const subscription = fakeSubscription();
    const readVersion = vi.fn(async () => KNOWN_VERSION);

    const pending = waitForTableChange({
      knownVersion: KNOWN_VERSION,
      readVersion,
      subscribe: subscription.subscribe,
      timeoutMs: TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    await expect(pending).resolves.toBe('timeout');

    const readsAtTimeout = readVersion.mock.calls.length;
    expect(readsAtTimeout).toBeGreaterThan(1);
    await vi.advanceTimersByTimeAsync(5 * TABLE_SAFETY_RECHECK_MS);
    expect(readVersion).toHaveBeenCalledTimes(readsAtTimeout);
    expect(vi.getTimerCount()).toBe(0);
  });
});
