import { describe, it, expect } from 'vitest';
import { ObjectId } from 'mongodb';
import { McpToolError } from '@/lib/mcp/errors';
import { decodeCursor, encodeCursor, startCursor } from './cursor';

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
});
