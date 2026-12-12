import { describe, it, expect } from 'vitest';
import {
  FEEDBACK_MESSAGE_MAX_LENGTH,
  FEEDBACK_PAGE_MAX_LENGTH,
  submitFeedbackSchema,
} from './feedback';

const validInput = { category: 'bug', message: 'The timer freezes', page: '/matches/abc' };

describe('submitFeedbackSchema', () => {
  it('accepts a complete submission', () => {
    expect(submitFeedbackSchema.safeParse(validInput).success).toBe(true);
  });

  it('accepts a submission without a page', () => {
    const result = submitFeedbackSchema.safeParse({ category: 'idea', message: 'Dark mode toggle' });
    expect(result.success).toBe(true);
    expect(result.success && result.data.page).toBeUndefined();
  });

  it('accepts every category', () => {
    for (const category of ['bug', 'idea', 'other']) {
      expect(submitFeedbackSchema.safeParse({ ...validInput, category }).success).toBe(true);
    }
  });

  it('rejects an unknown category', () => {
    expect(submitFeedbackSchema.safeParse({ ...validInput, category: 'praise' }).success).toBe(false);
  });

  it('trims the message', () => {
    const result = submitFeedbackSchema.safeParse({ ...validInput, message: '  hello  ' });
    expect(result.success && result.data.message).toBe('hello');
  });

  it('rejects a message that is empty after trimming', () => {
    expect(submitFeedbackSchema.safeParse({ ...validInput, message: '   ' }).success).toBe(false);
  });

  it('accepts a message of exactly the maximum length', () => {
    const message = 'a'.repeat(FEEDBACK_MESSAGE_MAX_LENGTH);
    expect(submitFeedbackSchema.safeParse({ ...validInput, message }).success).toBe(true);
  });

  it('rejects a message longer than the maximum length', () => {
    const message = 'a'.repeat(FEEDBACK_MESSAGE_MAX_LENGTH + 1);
    expect(submitFeedbackSchema.safeParse({ ...validInput, message }).success).toBe(false);
  });

  it('rejects a page that does not start with a slash', () => {
    expect(submitFeedbackSchema.safeParse({ ...validInput, page: 'settings' }).success).toBe(false);
  });

  it('rejects a page longer than the maximum length', () => {
    const page = '/' + 'a'.repeat(FEEDBACK_PAGE_MAX_LENGTH);
    expect(submitFeedbackSchema.safeParse({ ...validInput, page }).success).toBe(false);
  });

  it('rejects a missing message', () => {
    expect(submitFeedbackSchema.safeParse({ category: 'bug' }).success).toBe(false);
  });
});
