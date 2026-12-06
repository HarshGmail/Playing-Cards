import { afterEach, describe, expect, it, vi } from 'vitest';
import { fisherYatesShuffle } from './shuffle';
import { secureRandomBelow, secureShuffle } from './secureShuffle';
import { buildShoe } from './showdownCards';

const PERMUTATION_SHUFFLES = 48_000;
const POSITION_SHUFFLES = 30_000;
const PERMUTATION_CHI_SQUARE_LIMIT = 62;
const POSITION_CHI_SQUARE_LIMIT = 75;

function chiSquare(observed: number[], expected: number): number {
  return observed.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
}

function sortedCopy(items: string[]): string[] {
  return [...items].sort();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('fisherYatesShuffle', () => {
  it('asks for one index per position, from the whole range down to two', () => {
    const requested: number[] = [];
    fisherYatesShuffle([1, 2, 3, 4, 5], (exclusiveMax) => {
      requested.push(exclusiveMax);
      return 0;
    });
    expect(requested).toEqual([5, 4, 3, 2]);
  });

  it('is fully determined by the random indices it is given', () => {
    const alwaysFirst = () => 0;
    expect(fisherYatesShuffle(['a', 'b', 'c', 'd'], alwaysFirst)).toEqual(['b', 'c', 'd', 'a']);
    const alwaysSelf = (exclusiveMax: number) => exclusiveMax - 1;
    expect(fisherYatesShuffle(['a', 'b', 'c', 'd'], alwaysSelf)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('leaves the input untouched', () => {
    const input = ['a', 'b', 'c'];
    fisherYatesShuffle(input, () => 0);
    expect(input).toEqual(['a', 'b', 'c']);
  });
});

describe('secureShuffle', () => {
  it('uses every card of a single deck exactly once', () => {
    const shoe = buildShoe(1);
    const shuffled = secureShuffle(shoe);
    expect(shuffled).toHaveLength(54);
    expect(new Set(shuffled).size).toBe(54);
    expect(sortedCopy(shuffled)).toEqual(sortedCopy(shoe));
  });

  it('uses every card of a multi-deck shoe exactly once', () => {
    const shoe = buildShoe(3);
    const shuffled = secureShuffle(shoe);
    expect(shuffled).toHaveLength(162);
    expect(sortedCopy(shuffled)).toEqual(sortedCopy(shoe));
  });

  it('never touches Math.random', () => {
    const mathRandom = vi.spyOn(Math, 'random');
    secureShuffle(buildShoe(2));
    expect(mathRandom).not.toHaveBeenCalled();
  });

  it('returns indices inside the requested range', () => {
    for (let draw = 0; draw < 2_000; draw += 1) {
      const value = secureRandomBelow(7);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(7);
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it('produces every ordering of a small deck equally often (chi-square)', () => {
    const deck = ['a', 'b', 'c', 'd'];
    const counts = new Map<string, number>();
    for (let run = 0; run < PERMUTATION_SHUFFLES; run += 1) {
      const key = secureShuffle(deck).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(24);
    const statistic = chiSquare(Array.from(counts.values()), PERMUTATION_SHUFFLES / 24);
    expect(statistic).toBeLessThan(PERMUTATION_CHI_SQUARE_LIMIT);
  });

  it('puts each card in each position equally often (chi-square)', () => {
    const deck = ['a', 'b', 'c', 'd', 'e', 'f'];
    const positionCounts = deck.map(() => deck.map(() => 0));
    for (let run = 0; run < POSITION_SHUFFLES; run += 1) {
      secureShuffle(deck).forEach((card, position) => {
        positionCounts[deck.indexOf(card)][position] += 1;
      });
    }
    const statistic = chiSquare(positionCounts.flat(), POSITION_SHUFFLES / deck.length);
    expect(statistic).toBeLessThan(POSITION_CHI_SQUARE_LIMIT);
  });
});
