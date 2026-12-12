import { describe, it, expect } from 'vitest';
import { definedEntries, exclusiveUntil } from './queryInput';

describe('exclusiveUntil', () => {
  it('extends a bare date to the end of that day', () => {
    expect(exclusiveUntil('2026-03-31').toISOString()).toBe('2026-04-01T00:00:00.000Z');
  });

  it('keeps a full timestamp as the exact bound', () => {
    expect(exclusiveUntil('2026-03-31T12:30:00Z').toISOString()).toBe('2026-03-31T12:30:00.000Z');
  });
});

describe('definedEntries', () => {
  it('drops keys whose value is undefined and keeps the rest', () => {
    expect(definedEntries({ a: 1, b: undefined, c: null })).toEqual({ a: 1, c: null });
  });
});
