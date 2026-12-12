import { describe, it, expect } from 'vitest';
import { ObjectId } from 'mongodb';
import { McpToolError } from '@/lib/mcp/errors';
import {
  decodeCursor,
  decodeSortCursor,
  encodeCursor,
  encodeSortCursor,
  startCursor,
} from './cursor';

const MATCH_ID = new ObjectId().toString();

function encodeRaw(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

describe('cursor', () => {
  it('round-trips a match position', () => {
    const cursor = { matchId: MATCH_ID, index: 42 };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('round-trips an offset position with no match', () => {
    expect(decodeCursor(encodeCursor({ matchId: null, index: 500 }))).toEqual({
      matchId: null,
      index: 500,
    });
  });

  it('starts at the beginning when no cursor is given', () => {
    expect(decodeCursor(null)).toEqual(startCursor());
  });

  it('rejects text that is not a cursor', () => {
    expect(() => decodeCursor('not-a-cursor!!')).toThrow(McpToolError);
  });

  it('rejects a negative or fractional index', () => {
    expect(() => decodeCursor(encodeRaw({ m: null, i: -1 }))).toThrow(McpToolError);
    expect(() => decodeCursor(encodeRaw({ m: null, i: 1.5 }))).toThrow(McpToolError);
  });

  it('rejects a match id that is not an ObjectId', () => {
    expect(() => decodeCursor(encodeRaw({ m: 'not-an-id', i: 0 }))).toThrow(McpToolError);
  });

  it('rejects a sort cursor passed where a page cursor is expected', () => {
    const sortCursor = encodeSortCursor({
      column: 'score',
      order: 'asc',
      value: 4,
      matchId: MATCH_ID,
      index: 1,
    });
    expect(() => decodeCursor(sortCursor)).toThrow(McpToolError);
  });
});

describe('sort cursor', () => {
  const TARGET = { column: 'score', order: 'desc' as const };

  it('round-trips the last sort value and row position', () => {
    const cursor = { column: 'score', order: 'desc' as const, value: 9, matchId: MATCH_ID, index: 3 };
    expect(decodeSortCursor(encodeSortCursor(cursor), TARGET)).toEqual(cursor);
  });

  it('round-trips a blank value and a row with no match', () => {
    const cursor = { column: 'score', order: 'desc' as const, value: null, matchId: '', index: 0 };
    expect(decodeSortCursor(encodeSortCursor(cursor), TARGET)).toEqual(cursor);
  });

  it('refuses a cursor issued for another column or order', () => {
    const encoded = encodeSortCursor({
      column: 'score',
      order: 'desc',
      value: 9,
      matchId: MATCH_ID,
      index: 3,
    });
    expect(() => decodeSortCursor(encoded, { column: 'round', order: 'desc' })).toThrow(McpToolError);
    expect(() => decodeSortCursor(encoded, { column: 'score', order: 'asc' })).toThrow(McpToolError);
  });

  it('refuses a page cursor and text that is not a cursor', () => {
    expect(() => decodeSortCursor(encodeCursor({ matchId: MATCH_ID, index: 2 }), TARGET)).toThrow(
      McpToolError
    );
    expect(() => decodeSortCursor('not-a-cursor!!', TARGET)).toThrow(McpToolError);
  });

  it('refuses a value that is not a scalar', () => {
    const encoded = encodeRaw({ c: 'score', o: 'desc', v: { nested: true }, m: MATCH_ID, i: 0 });
    expect(() => decodeSortCursor(encoded, TARGET)).toThrow(McpToolError);
  });
});
