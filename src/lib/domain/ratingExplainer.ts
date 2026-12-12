import { TIER_THRESHOLDS, TOP_TIER, type RatingTierName } from './ratingTier';

export interface TierRange {
  name: RatingTierName;
  min: number | null;
  max: number | null;
}

export function tierRanges(): TierRange[] {
  const bounded = TIER_THRESHOLDS.map((tier, index) => ({
    name: tier.name,
    min: index === 0 ? null : TIER_THRESHOLDS[index - 1].below,
    max: tier.below - 1,
  }));
  const highestThreshold = TIER_THRESHOLDS[TIER_THRESHOLDS.length - 1].below;
  return [...bounded, { name: TOP_TIER, min: highestThreshold, max: null }];
}

export function formatTierRange({ min, max }: TierRange): string {
  if (min === null && max !== null) return `Below ${max + 1}`;
  if (max === null && min !== null) return `${min}+`;
  return `${min}–${max}`;
}

export function formatDelta(delta: number): string {
  const rounded = Math.round(delta);
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `${rounded}`;
  return '±0';
}

export function formatRatingWithUncertainty(rating: number, uncertainty: number): string {
  return `${Math.round(rating)} ± ${Math.round(uncertainty)}`;
}

export const RATING_UNCERTAINTY_TOOLTIP =
  'How unsure we are of this rating. The number is a cautious estimate, and the ± shrinks as you play more rounds.';
