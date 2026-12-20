import { EventEmitter } from 'node:events';
import { logger } from '@/lib/logger';
import type { MatchTopic, RealtimeChange, UserTopic } from './protocol';

const CHANGE_EVENT = 'change';

type SharedGlobal = typeof globalThis & { __playingCardsBus?: EventEmitter };

function sharedEmitter(): EventEmitter {
  const shared = globalThis as SharedGlobal;
  shared.__playingCardsBus ??= new EventEmitter();
  return shared.__playingCardsBus;
}

export function subscribeToChanges(listener: (change: RealtimeChange) => void): () => void {
  const emitter = sharedEmitter();
  emitter.on(CHANGE_EVENT, listener);
  return () => {
    emitter.off(CHANGE_EVENT, listener);
  };
}

export function hasChangeListeners(): boolean {
  return sharedEmitter().listenerCount(CHANGE_EVENT) > 0;
}

function emitChange(change: RealtimeChange): void {
  if (!hasChangeListeners()) return;
  try {
    sharedEmitter().emit(CHANGE_EVENT, change);
  } catch (err) {
    logger.warn('Realtime publish failed', {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

export function publishMatchChange(matchId: string, topics: readonly MatchTopic[]): void {
  if (topics.length === 0) return;
  emitChange({ scope: 'match', matchId, topics });
}

export function publishUserChange(userId: string, topics: readonly UserTopic[]): void {
  if (topics.length === 0) return;
  emitChange({ scope: 'user', userId, topics });
}
