import { describe, it, expect } from 'vitest';
import { gameKeyMatchesFilter, isValidGameFilter } from './gameFilter';

describe('isValidGameFilter', () => {
  it('accepts all, other and lowercase game keys', () => {
    expect(isValidGameFilter('all')).toBe(true);
    expect(isValidGameFilter('other')).toBe(true);
    expect(isValidGameFilter('least-count')).toBe(true);
    expect(isValidGameFilter('liar-s-uno')).toBe(true);
  });

  it('rejects free text and uppercase keys', () => {
    expect(isValidGameFilter('Least Count')).toBe(false);
    expect(isValidGameFilter('UNO')).toBe(false);
    expect(isValidGameFilter('uno; drop')).toBe(false);
    expect(isValidGameFilter('')).toBe(false);
  });
});

describe('gameKeyMatchesFilter', () => {
  it('matches every game for all', () => {
    expect(gameKeyMatchesFilter('uno', 'all')).toBe(true);
    expect(gameKeyMatchesFilter('rummy', 'all')).toBe(true);
  });

  it('matches one named key exactly', () => {
    expect(gameKeyMatchesFilter('uno-flip', 'uno-flip')).toBe(true);
    expect(gameKeyMatchesFilter('uno', 'uno-flip')).toBe(false);
  });

  it('matches only games outside the named variants for other', () => {
    expect(gameKeyMatchesFilter('rummy', 'other')).toBe(true);
    expect(gameKeyMatchesFilter('least-showdown', 'other')).toBe(false);
    expect(gameKeyMatchesFilter('least-count', 'other')).toBe(false);
  });
});
