import { describe, it, expect } from 'vitest';
import {
  tierRanges,
  formatTierRange,
  formatDelta,
  formatRatingWithUncertainty,
} from './ratingExplainer';

describe('tierRanges', () => {
  it('covers every rating with contiguous, non-overlapping ranges', () => {
    const ranges = tierRanges();
    expect(ranges[0].min).toBeNull();
    expect(ranges[ranges.length - 1].max).toBeNull();
    for (let i = 1; i < ranges.length; i++) {
      expect(ranges[i].min).toBe((ranges[i - 1].max as number) + 1);
    }
  });

  it('formats open and closed ranges', () => {
    const [bronze, silver] = tierRanges();
    const diamond = tierRanges().at(-1)!;
    expect(formatTierRange(bronze)).toBe('Below 1100');
    expect(formatTierRange(silver)).toBe('1100–1249');
    expect(formatTierRange(diamond)).toBe('1550+');
  });
});

describe('formatDelta', () => {
  it('signs and rounds', () => {
    expect(formatDelta(11.4)).toBe('+11');
    expect(formatDelta(-9.6)).toBe('-10');
    expect(formatDelta(0.3)).toBe('±0');
    expect(formatDelta(-0.3)).toBe('±0');
  });
});

describe('formatRatingWithUncertainty', () => {
  it('shows the rounded rating with a plus-minus range', () => {
    expect(formatRatingWithUncertainty(1210.4, 39.6)).toBe('1210 ± 40');
  });
});
