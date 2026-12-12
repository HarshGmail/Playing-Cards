import { describe, it, expect } from 'vitest';
import { getRatingTier, formatWinPct } from './ratingTier';

describe('getRatingTier', () => {
  it('maps ratings below 1000 to Bronze', () => {
    expect(getRatingTier(0)).toBe('Bronze');
    expect(getRatingTier(999)).toBe('Bronze');
  });

  it('switches tier exactly at each threshold', () => {
    expect(getRatingTier(1000)).toBe('Silver');
    expect(getRatingTier(1149)).toBe('Silver');
    expect(getRatingTier(1150)).toBe('Gold');
    expect(getRatingTier(1249)).toBe('Gold');
    expect(getRatingTier(1250)).toBe('Platinum');
    expect(getRatingTier(1319)).toBe('Platinum');
    expect(getRatingTier(1320)).toBe('Diamond');
  });

  it('keeps a brand-new player out of Bronze', () => {
    expect(getRatingTier(1044)).toBe('Silver');
  });

  it('puts a typical settled player near 1200 in Gold', () => {
    expect(getRatingTier(1200)).toBe('Gold');
  });

  it('keeps very high ratings in Diamond', () => {
    expect(getRatingTier(2400)).toBe('Diamond');
  });
});

describe('formatWinPct', () => {
  it('rounds a 0..1 ratio to a whole percent', () => {
    expect(formatWinPct(0)).toBe('0%');
    expect(formatWinPct(0.456)).toBe('46%');
    expect(formatWinPct(1)).toBe('100%');
  });
});
