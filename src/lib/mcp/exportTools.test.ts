import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';

vi.mock('@/lib/matches/service', () => ({
  createMatch: vi.fn(),
  endMatch: vi.fn(),
  findUsersByUsername: vi.fn(),
  getActiveRoster: vi.fn(),
  getMatchStandings: vi.fn(),
  listFriends: vi.fn(),
  listUserMatches: vi.fn(),
  submitRound: vi.fn(),
}));
vi.mock('@/lib/mcp/export/exportData', () => ({
  exportData: vi.fn(async () => ({ csv: 'match_id\n', nextCursor: null, rows: 0 })),
}));

const { mcpTools } = await import('./tools');
const { exportData } = await import('@/lib/mcp/export/exportData');

const CONTEXT = { userId: 'viewer-id', origin: 'https://app.test' };
const exportSchema = z.object(mcpTools.export_data.inputSchema);

describe('export_data input schema', () => {
  it('accepts a dataset alone and fills in the defaults', () => {
    const parsed = exportSchema.parse({ dataset: 'rounds' });

    expect(parsed.game).toBe('all');
    expect(parsed.limit).toBe(500);
    expect(parsed.matchId).toBeUndefined();
    expect(parsed.cursor).toBeUndefined();
  });

  it('rejects a dataset that is not in the list', () => {
    expect(exportSchema.safeParse({ dataset: 'users' }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'sessions' }).success).toBe(false);
  });

  it('accepts every dataset the describe tool documents', () => {
    const datasets = [
      'matches',
      'rounds',
      'standings',
      'online_deals',
      'online_moves',
      'move_quality',
      'player_stats',
      'records',
      'milestones',
    ];
    for (const dataset of datasets) {
      expect(exportSchema.safeParse({ dataset }).success, dataset).toBe(true);
    }
  });

  it('keeps limit between 1 and 1000', () => {
    expect(exportSchema.safeParse({ dataset: 'rounds', limit: 0 }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'rounds', limit: 1001 }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'rounds', limit: 1.5 }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'rounds', limit: 1000 }).success).toBe(true);
  });

  it('accepts all, other and game keys, and rejects free text', () => {
    expect(exportSchema.safeParse({ dataset: 'matches', game: 'all' }).success).toBe(true);
    expect(exportSchema.safeParse({ dataset: 'matches', game: 'other' }).success).toBe(true);
    expect(exportSchema.safeParse({ dataset: 'matches', game: 'uno-flip' }).success).toBe(true);
    expect(exportSchema.safeParse({ dataset: 'matches', game: 'Least Count' }).success).toBe(false);
  });

  it('accepts an ISO date for since and rejects other text', () => {
    expect(exportSchema.safeParse({ dataset: 'matches', since: '2026-01-31' }).success).toBe(true);
    expect(exportSchema.safeParse({ dataset: 'matches', since: 'last tuesday' }).success).toBe(
      false
    );
  });

  it('rejects an empty cursor', () => {
    expect(exportSchema.safeParse({ dataset: 'rounds', cursor: '' }).success).toBe(false);
  });
});

describe('export_data handler', () => {
  beforeEach(() => {
    vi.mocked(exportData).mockClear();
  });

  it('passes the viewer and the parsed arguments to the exporter', async () => {
    const args = exportSchema.parse({
      dataset: 'standings',
      game: 'uno',
      since: '2026-02-01',
      limit: 25,
    });

    const result = await mcpTools.export_data.handler(CONTEXT, args);

    expect(exportData).toHaveBeenCalledWith({
      viewerId: 'viewer-id',
      dataset: 'standings',
      game: 'uno',
      matchId: null,
      since: new Date('2026-02-01'),
      limit: 25,
      cursor: null,
    });
    expect(result).toEqual({ csv: 'match_id\n', nextCursor: null, rows: 0 });
  });

  it('passes a match id and cursor through unchanged', async () => {
    const args = exportSchema.parse({ dataset: 'rounds', matchId: 'abc123', cursor: 'xyz' });

    await mcpTools.export_data.handler(CONTEXT, args);

    expect(exportData).toHaveBeenCalledWith(
      expect.objectContaining({ matchId: 'abc123', cursor: 'xyz', since: null, limit: 500 })
    );
  });
});

describe('describe_data tool', () => {
  it('takes no input and returns the dictionary as CSV text', async () => {
    expect(z.object(mcpTools.describe_data.inputSchema).parse({})).toEqual({});

    const text = await mcpTools.describe_data.handler(CONTEXT, {});

    expect(typeof text).toBe('string');
    expect(String(text).split('\n')[0]).toBe('dataset,column,type,meaning');
  });
});
