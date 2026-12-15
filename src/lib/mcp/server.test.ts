import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/matches/service', () => ({
  createMatch: vi.fn(),
  endMatch: vi.fn(),
  findUsersByUsername: vi.fn(async () => []),
  getActiveRoster: vi.fn(),
  getMatchStandings: vi.fn(),
  listFriends: vi.fn(async () => []),
  listUserMatches: vi.fn(),
  submitRound: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));
vi.mock('@/lib/db/collections', () => ({
  getMatches: vi.fn(),
  getUsers: vi.fn(),
  getLiveGames: vi.fn(),
  getOnlineShowdownGames: vi.fn(),
}));
vi.mock('@/lib/matches/onlineShowdownHistory', () => ({ saveRoundHistory: vi.fn() }));
vi.mock('@/lib/api/viewableMatch', () => ({ canWatchMatch: vi.fn(async () => false) }));
vi.mock('@/lib/domain/matchInvites', () => ({ invitePlayersToMatch: vi.fn(), forceAddPlayerToMatch: vi.fn() }));
vi.mock('../../../docs/LEAST_SHOWDOWN.md', () => ({ default: '' }));
vi.mock('../../../docs/UNO.md', () => ({ default: '' }));
vi.mock('@/lib/mcp/export/exportData', () => ({
  exportData: vi.fn(async () => ({ csv: 'match_id\n', nextCursor: null, rows: 0 })),
}));

const { handleMcpRequest } = await import('./server');

const EXPECTED_TOOLS = [
  'list_friends',
  'create_match',
  'add_round',
  'get_standings',
  'list_my_matches',
  'end_match',
  'describe_data',
  'describe_filters',
  'export_data',
  'live_view',
  'live_legal_actions',
  'live_act',
  'live_wait',
  'live_deal',
  'live_cancel',
  'live_create_match',
  'add_player',
  'game_rules',
  'showdown_review',
  'set_play_mode',
  'edit_round_scores',
  'rename_match',
  'delete_match',
  'add_player_directly',
];

function rpc(method: string, params: Record<string, unknown> = {}): Request {
  return new Request('https://app.test/api/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}

const CONTEXT = { userId: 'user-1', origin: 'https://app.test' };

describe('MCP server', () => {
  it('lists every Ved tool with a description and a schema', async () => {
    const response = await handleMcpRequest(rpc('tools/list'), CONTEXT);
    const body = await response.json();
    const names = body.result.tools.map((tool: { name: string }) => tool.name);

    expect(names.sort()).toEqual([...EXPECTED_TOOLS].sort());
    for (const tool of body.result.tools) {
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema.type).toBe('object');
    }
  });

  it('returns a tool error, not a crash, when a username is unknown', async () => {
    const response = await handleMcpRequest(
      rpc('tools/call', {
        name: 'add_round',
        arguments: { match_id: 'm1', scores: { ghost: 5 } },
      }),
      CONTEXT
    );
    const body = await response.json();

    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toBe('Unknown username: ghost');
  });

  it('returns describe_data as plain CSV text, not a JSON string', async () => {
    const response = await handleMcpRequest(rpc('tools/call', { name: 'describe_data', arguments: {} }), CONTEXT);
    const body = await response.json();

    expect(body.result.isError).toBeUndefined();
    expect(body.result.content[0].text.startsWith('dataset,column,type,meaning\n')).toBe(true);
  });

  it('rejects an unknown export dataset before running the export', async () => {
    const response = await handleMcpRequest(
      rpc('tools/call', { name: 'export_data', arguments: { dataset: 'passwords' } }),
      CONTEXT
    );
    const body = await response.json();

    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toContain('dataset');
  });
});
