import { describe, it, expect } from 'vitest';
import { canSubmitFeedback, FEEDBACK_LIMIT_PER_DAY, FEEDBACK_WINDOW_MS } from './rateLimit';

describe('canSubmitFeedback', () => {
  it('allows submissions while under the daily limit', () => {
    expect(canSubmitFeedback(0)).toBe(true);
    expect(canSubmitFeedback(FEEDBACK_LIMIT_PER_DAY - 1)).toBe(true);
  });

  it('blocks submissions once the daily limit is reached', () => {
    expect(canSubmitFeedback(FEEDBACK_LIMIT_PER_DAY)).toBe(false);
    expect(canSubmitFeedback(FEEDBACK_LIMIT_PER_DAY + 3)).toBe(false);
  });

  it('uses a 24 hour window', () => {
    expect(FEEDBACK_WINDOW_MS).toBe(24 * 60 * 60 * 1000);
  });
});
