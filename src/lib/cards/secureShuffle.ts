import { randomInt } from 'node:crypto';
import { fisherYatesShuffle, type RandomBelow } from './shuffle';

export const secureRandomBelow: RandomBelow = (exclusiveMax) => randomInt(exclusiveMax);

export function secureShuffle<T>(items: readonly T[]): T[] {
  return fisherYatesShuffle(items, secureRandomBelow);
}
