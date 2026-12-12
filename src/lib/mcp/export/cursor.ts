import { ObjectId } from 'mongodb';
import { McpToolError } from '@/lib/mcp/errors';

export interface PageCursor {
  matchId: string | null;
  index: number;
}

const START_CURSOR: PageCursor = { matchId: null, index: 0 };
const INVALID_CURSOR_MESSAGE =
  'Invalid cursor. Pass the nextCursor from the previous page, or omit it.';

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
