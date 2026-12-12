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

describe('export_data advanced input schema', () => {
  it('accepts a list of games and rejects a list with a bad game', () => {
    expect(exportSchema.safeParse({ dataset: 'matches', game: ['uno', 'least-count'] }).success).toBe(
      true
    );
    expect(exportSchema.safeParse({ dataset: 'matches', game: ['uno', 'Least Count'] }).success).toBe(
      false
    );
  });

  it('caps matchIds at 50 and rejects an empty list', () => {
    const ids = Array.from({ length: 51 }, (_, index) => `id${index}`);
    expect(exportSchema.safeParse({ dataset: 'matches', matchIds: ids }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'matches', matchIds: [] }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'matches', matchIds: ['abc'] }).success).toBe(true);
  });

  it('keeps round and deal numbers at 1 or more and regret at 0 or more', () => {
    expect(exportSchema.safeParse({ dataset: 'rounds', roundFrom: 0 }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'online_deals', dealTo: 3 }).success).toBe(true);
    expect(exportSchema.safeParse({ dataset: 'online_moves', minRegret: -1 }).success).toBe(false);
  });

  it('accepts only asc or desc for order and only the aggregate functions', () => {
    expect(exportSchema.safeParse({ dataset: 'rounds', order: 'up' }).success).toBe(false);
    expect(exportSchema.safeParse({ dataset: 'rounds', order: 'desc' }).success).toBe(true);
    expect(
      exportSchema.safeParse({ dataset: 'rounds', aggregate: [{ column: 'score', fn: 'median' }] })
        .success
    ).toBe(false);
    expect(
      exportSchema.safeParse({ dataset: 'rounds', aggregate: [{ column: 'score', fn: 'avg' }] })
        .success
    ).toBe(true);
  });

  it('rejects an until that is not a date', () => {
    expect(exportSchema.safeParse({ dataset: 'matches', until: 'someday' }).success).toBe(false);
  });
});

describe('export_data advanced handler', () => {
  beforeEach(() => {
    vi.mocked(exportData).mockClear();
  });

  it('passes a query only when an advanced argument is given', async () => {
    await mcpTools.export_data.handler(CONTEXT, exportSchema.parse({ dataset: 'rounds' }));

    expect(vi.mocked(exportData).mock.calls[0][0]).not.toHaveProperty('query');
  });

  it('passes filters, projection and aggregation through as a query', async () => {
    const args = exportSchema.parse({
      dataset: 'rounds',
      player: 'fred',
      until: '2026-03-31',
      groupBy: ['player_username'],
      aggregate: [{ column: 'score', fn: 'avg' }],
    });

    await mcpTools.export_data.handler(CONTEXT, args);

    expect(exportData).toHaveBeenCalledWith(
      expect.objectContaining({
        viewerId: 'viewer-id',
        query: {
          player: 'fred',
          until: new Date('2026-04-01T00:00:00Z'),
          groupBy: ['player_username'],
          aggregate: [{ column: 'score', fn: 'avg' }],
        },
      })
    );
  });
});

describe('describe_filters tool', () => {
  it('takes no input and returns the filter table as CSV text', async () => {
    expect(z.object(mcpTools.describe_filters.inputSchema).parse({})).toEqual({});

    const text = await mcpTools.describe_filters.handler(CONTEXT, {});

    expect(String(text).split('\n')[0]).toBe('dataset,filters,outcomes,optional_columns');
  });
});
