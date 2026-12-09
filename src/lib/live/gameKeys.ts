import type { LiveGameOptionKey } from './engine';
import { LEAST_COUNT_LIVE_OPTIONS } from './leastCount/options';
import { LEAST_SHOWDOWN_LIVE_OPTIONS } from './leastShowdown/options';
import { UNO_CLASSIC_LIVE_OPTIONS } from './uno/classic/options';
import { UNO_FLIP_LIVE_OPTIONS } from './uno/flip/options';
import { UNO_NO_MERCY_LIVE_OPTIONS } from './uno/noMercy/options';
import { LIARS_LIVE_OPTIONS } from './uno/liars/options';

export const LIVE_GAME_KEYS = [
  'least-showdown',
  'least-count',
  'uno',
  'uno-no-mercy',
  'liar-s-uno',
  'uno-flip',
] as const;

export type LiveGameKey = (typeof LIVE_GAME_KEYS)[number];

const LIVE_GAME_OPTIONS: Record<LiveGameKey, readonly LiveGameOptionKey[]> = {
  'least-showdown': LEAST_SHOWDOWN_LIVE_OPTIONS,
  'least-count': LEAST_COUNT_LIVE_OPTIONS,
  uno: UNO_CLASSIC_LIVE_OPTIONS,
  'uno-no-mercy': UNO_NO_MERCY_LIVE_OPTIONS,
  'liar-s-uno': LIARS_LIVE_OPTIONS,
  'uno-flip': UNO_FLIP_LIVE_OPTIONS,
};

export function registeredLiveGameKeys(): readonly LiveGameKey[] {
  return LIVE_GAME_KEYS;
}

export function isLiveGameKey(key: string | null | undefined): key is LiveGameKey {
  return LIVE_GAME_KEYS.some((known) => known === key);
}

export function liveOptionsFor(key: string | null | undefined): readonly LiveGameOptionKey[] {
  return isLiveGameKey(key) ? LIVE_GAME_OPTIONS[key] : [];
}
