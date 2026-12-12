import { ObjectId } from 'mongodb';
import { McpToolError } from '@/lib/mcp/errors';
import type { SortOrder } from './dictionary';

export interface PageCursor {
  matchId: string | null;
  index: number;
}

export type CursorValue = string | number | boolean | null;

export interface SortCursor {
  column: string;
  order: SortOrder;
  value: CursorValue;
  matchId: string;
  index: number;
}

export interface SortCursorTarget {
  column: string;
  order: SortOrder;
}

const START_CURSOR: PageCursor = { matchId: null, index: 0 };
const INVALID_CURSOR_MESSAGE =
  'Invalid cursor. Pass the nextCursor from the previous page, or omit it.';
const INVALID_SORT_CURSOR_MESSAGE =
  'Invalid cursor for this orderBy and order. Pass the nextCursor from the same query, or omit it.';
const PAGE_CURSOR_KEYS = 'i,m';

export function startCursor(): PageCursor {
  return START_CURSOR;
}

export function encodeCursor(cursor: PageCursor): string {
  return Buffer.from(JSON.stringify({ m: cursor.matchId, i: cursor.index }), 'utf8').toString(
    'base64url'
  );
}

function isWellFormed(value: unknown): value is { m: string | null; i: number } {
  if (typeof value !== 'object' || value === null) return false;
  if (Object.keys(value).sort().join(',') !== PAGE_CURSOR_KEYS) return false;
  const candidate = value as { m?: unknown; i?: unknown };
  const matchIdOk =
    candidate.m === null || (typeof candidate.m === 'string' && ObjectId.isValid(candidate.m));
  const indexOk = Number.isInteger(candidate.i) && (candidate.i as number) >= 0;
  return matchIdOk && indexOk;
}

export function decodeCursor(encoded: string | null): PageCursor {
  if (encoded === null) return START_CURSOR;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new McpToolError(INVALID_CURSOR_MESSAGE);
  }
  if (!isWellFormed(parsed)) throw new McpToolError(INVALID_CURSOR_MESSAGE);
  return { matchId: parsed.m, index: parsed.i };
}

export function encodeSortCursor(cursor: SortCursor): string {
  return Buffer.from(
    JSON.stringify({
      c: cursor.column,
      o: cursor.order,
      v: cursor.value,
      m: cursor.matchId,
      i: cursor.index,
    }),
    'utf8'
  ).toString('base64url');
}

function isCursorValue(value: unknown): value is CursorValue {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

interface SortPayload {
  c: string;
  o: SortOrder;
  v: CursorValue;
  m: string;
  i: number;
}

function isWellFormedSortPayload(value: unknown): value is SortPayload {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  const matchIdOk =
    candidate.m === '' || (typeof candidate.m === 'string' && ObjectId.isValid(candidate.m));
  return (
    typeof candidate.c === 'string' &&
    (candidate.o === 'asc' || candidate.o === 'desc') &&
    isCursorValue(candidate.v) &&
    matchIdOk &&
    Number.isInteger(candidate.i) &&
    (candidate.i as number) >= 0
  );
}

export function decodeSortCursor(encoded: string, target: SortCursorTarget): SortCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new McpToolError(INVALID_SORT_CURSOR_MESSAGE);
  }
  if (
    !isWellFormedSortPayload(parsed) ||
    parsed.c !== target.column ||
    parsed.o !== target.order
  ) {
    throw new McpToolError(INVALID_SORT_CURSOR_MESSAGE);
  }
  return {
    column: parsed.c,
    order: parsed.o,
    value: parsed.v,
    matchId: parsed.m,
    index: parsed.i,
  };
}
