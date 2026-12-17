import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';

const fake = vi.hoisted(() => ({
  matches: new Map<string, Record<string, unknown>>(),
  games: new Map<string, Record<string, unknown>>(),
  users: new Map<string, Record<string, unknown>>(),
  players: new Map<string, { userId: string; username: string; name: string }>(),
  friends: new Map<string, { userId: string; username: string; name: string }[]>(),
  canWatch: { value: true },
  createMatch: null as unknown as ReturnType<typeof vi.fn>,
  findUsersByUsername: null as unknown as ReturnType<typeof vi.fn>,
  invitePlayersToMatch: null as unknown as ReturnType<typeof vi.fn>,
  gamesCollection: null as unknown as Record<string, unknown>,
}));

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({
    findOne: async (filter: { _id: { toHexString(): string } }) => fake.matches.get(String(filter._id)) ?? null,
  }),
  getUsers: async () => ({
    findOne: async (filter: { _id: { toHexString(): string } }) => fake.users.get(String(filter._id)) ?? null,
  }),
  getLiveGames: async () => fake.gamesCollection,
  getOnlineShowdownGames: async () => fake.gamesCollection,
}));
vi.mock('@/lib/matches/onlineShowdownHistory', () => ({ saveRoundHistory: vi.fn() }));
vi.mock('@/lib/api/viewableMatch', () => ({
  canWatchMatch: async () => fake.canWatch.value,
}));
vi.mock('@/lib/domain/matchInvites', () => ({
  invitePlayersToMatch: (input: unknown) => fake.invitePlayersToMatch(input),
}));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));
vi.mock('@/lib/matches/service', () => {
  class FakeMatchServiceError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string
    ) {
      super(message);
    }
  }
  return {
    MatchServiceError: FakeMatchServiceError,
    completeRoundRecording: vi.fn(),
    persistRoundScores: vi.fn(),
    createMatch: (...args: unknown[]) => fake.createMatch(...args),
    findUsersByUsername: (...args: unknown[]) => fake.findUsersByUsername(...args),
    listFriends: async (userId: string) => fake.friends.get(userId) ?? [],
    loadPlayers: async (ids: string[]) =>
      new Map(ids.flatMap((id) => (fake.players.has(id) ? [[id, fake.players.get(id)!]] : []))),
  };
});
vi.mock('../../../../docs/LEAST_SHOWDOWN.md', () => ({ default: '# Least Showdown rules\nCall Show when lowest.' }));
vi.mock('../../../../docs/UNO.md', () => ({ default: '# UNO rules\nMatch colour, number or symbol.' }));

const { leastShowdownEngine } = await import('@/lib/live/leastShowdown/engine');
const { liveMcpTools } = await import('./tools');
const { MatchServiceError } = await import('@/lib/matches/service');

const ALICE = new ObjectId().toHexString();
const BOB = new ObjectId().toHexString();
const CAROL = new ObjectId().toHexString();
const DANA = new ObjectId().toHexString();
const MATCH_ID = new ObjectId().toHexString();
const ORIGIN = 'https://app.test';
const SHOWDOWN_SEATS = [ALICE, BOB, CAROL];
const GAME_VERSION = 2;

function seededRandomBelow(seed: number) {
  let state = seed >>> 0;
  return (exclusiveMax: number) => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state % exclusiveMax;
  };
}

function rosterEntry(userId: string, order: number) {
  return { userId, userName: userId, joinedAtRound: 1, status: 'active', dnfAfterRound: null, order };
}

function seedMatch(overrides: Record<string, unknown> = {}) {
  fake.matches.set(MATCH_ID, {
    _id: new ObjectId(MATCH_ID),
    name: 'Table night',
    nameLower: 'table night',
    creatorId: ALICE,
    creatorRole: 'score-and-play',
    rankPreference: 'lowest-first',
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'online',
    deckCount: 1,
    status: 'active',
    roundsPlayed: 0,
    version: 1,
    deletedAt: null,
    targetRounds: null,
    spectators: [],
    roster: SHOWDOWN_SEATS.map(rosterEntry),
    ...overrides,
  });
}

function seedTable() {
  const table = leastShowdownEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats: SHOWDOWN_SEATS,
    randomBelow: seededRandomBelow(3),
  });
  fake.games.set(MATCH_ID, {
    _id: MATCH_ID,
    matchId: MATCH_ID,
    gameKey: 'least-showdown',
    version: GAME_VERSION,
    dealCount: 1,
    table,
    roundRecorded: false,
    updatedAt: new Date(),
  });
  return table;
}

function context(userId: string) {
  return { userId, origin: ORIGIN };
}

interface LegalResult {
  csv: string;
  total: number;
  capped: boolean;
  version: number;
}

function legalRowsOf(result: LegalResult) {
  return result.csv
    .split('\n')
    .slice(1)
    .map((line) => line.split(','));
}

async function legalActionsFor(userId: string): Promise<LegalResult> {
  return (await liveMcpTools.live_legal_actions.handler(context(userId), { match_id: MATCH_ID })) as LegalResult;
}

beforeEach(() => {
  fake.matches.clear();
  fake.games.clear();
  fake.users.clear();
  fake.players.clear();
  fake.friends.clear();
  fake.canWatch.value = true;
  fake.createMatch = vi.fn(async () => ({ id: 'created-id', name: 'Card night', invitedCount: 1 }));
  fake.findUsersByUsername = vi.fn(async () => []);
  fake.invitePlayersToMatch = vi.fn(async ({ userIds }: { userIds: string[] }) =>
    userIds.map((userId) => ({ inviteId: 'invite-1', userId }))
  );
  fake.gamesCollection = {
    findOne: async (filter: { _id: string }) => fake.games.get(filter._id) ?? null,
    findOneAndReplace: async (filter: { _id: string; version: number }, replacement: Record<string, unknown>) => {
      const current = fake.games.get(filter._id);
      if (!current || current.version !== filter.version) return null;
      fake.games.set(filter._id, replacement);
      return replacement;
    },
  };
  fake.players.set(ALICE, { userId: ALICE, username: 'alice', name: 'Alice' });
  fake.players.set(BOB, { userId: BOB, username: 'bob', name: 'Bob' });
  fake.players.set(CAROL, { userId: CAROL, username: 'carol', name: 'Carol' });
  fake.users.set(ALICE, { _id: new ObjectId(ALICE), name: 'Alice' });
  fake.users.set(BOB, { _id: new ObjectId(BOB), name: 'Bob' });
  seedMatch();
});

describe('seating and visibility', () => {
  it('refuses legal moves and actions to a spectator, and never writes', async () => {
    seedTable();
    fake.canWatch.value = true;

    await expect(liveMcpTools.live_legal_actions.handler(context(DANA), { match_id: MATCH_ID })).rejects.toThrow(
      'Only seated players can do that in this match.'
    );
    await expect(
      liveMcpTools.live_act.handler(context(DANA), { match_id: MATCH_ID, action: { type: 'show' } })
    ).rejects.toThrow('Only seated players can do that in this match.');
    expect((fake.games.get(MATCH_ID) as { version: number }).version).toBe(GAME_VERSION);
  });

  it('answers a match the viewer cannot see with the same not-found message as a missing one', async () => {
    seedTable();
    fake.canWatch.value = false;

    await expect(liveMcpTools.live_view.handler(context(DANA), { match_id: MATCH_ID })).rejects.toThrow(
      'Match not found.'
    );
    await expect(liveMcpTools.live_view.handler(context(DANA), { match_id: new ObjectId().toHexString() })).rejects.toThrow(
      'Match not found.'
    );
  });

  it('never includes another seat hand in the view', async () => {
    const table = seedTable();
    const ownCodes = table.hands[ALICE];
    const otherCodes = [...table.hands[BOB], ...table.hands[CAROL]];

    const view = (await liveMcpTools.live_view.handler(context(ALICE), { match_id: MATCH_ID })) as string;

    expect(typeof view).toBe('string');
    for (const code of ownCodes) expect(view).toContain(code);
    for (const code of otherCodes) expect(view).not.toContain(code);
  });

  it('shows a designated spectator every seat hand and the next five deck cards while the setting is on', async () => {
    seedMatch({ spectators: [{ userId: DANA, userName: 'dana' }], spectatorsSeeHands: true });
    const table = seedTable();

    const view = (await liveMcpTools.live_view.handler(context(DANA), { match_id: MATCH_ID })) as string;

    expect(view).toContain('allHands');
    expect(view).toContain('upcomingCards');
    expect(view).toContain('spectators_see_hands');
    for (const seat of SHOWDOWN_SEATS) {
      for (const code of table.hands[seat]) expect(view).toContain(code);
    }
    for (const code of table.closedDeck.slice(0, 5)) expect(view).toContain(code);
    expect(view).not.toContain('closedDeck');
  });

  it('keeps a designated spectator on the player view while the setting is off', async () => {
    seedMatch({ spectators: [{ userId: DANA, userName: 'dana' }] });
    seedTable();

    const view = (await liveMcpTools.live_view.handler(context(DANA), { match_id: MATCH_ID })) as string;

    expect(view).not.toContain('allHands');
    expect(view).not.toContain('upcomingCards');
    expect(view).toContain('spectators_see_hands');
  });
});

describe('live_legal_actions and live_act', () => {
  it('lists the viewer legal moves as CSV rows with action ids', async () => {
    seedTable();

    const result = await legalActionsFor(ALICE);
    const rows = legalRowsOf(result);

    expect(result.csv.split('\n')[0]).toBe('action_id,kind,cards,options');
    expect(result.capped).toBe(false);
    expect(result.total).toBe(rows.length);
    expect(rows.some(([, kind]) => kind === 'show')).toBe(true);
    expect(result.version).toBe(GAME_VERSION);
  });

  it('applies a move named by action_id and bumps the stored version', async () => {
    seedTable();
    const legal = await legalActionsFor(ALICE);
    const [putDownActionId] = legalRowsOf(legal).find(([, kind]) => kind === 'put-down') ?? [];

    const view = await liveMcpTools.live_act.handler(context(ALICE), {
      match_id: MATCH_ID,
      action_id: putDownActionId,
      version: GAME_VERSION,
    });

    expect(typeof view).toBe('string');
    expect((fake.games.get(MATCH_ID) as { version: number }).version).toBe(GAME_VERSION + 1);
  });

  it('answers an unknown action_id with a readable error and writes nothing', async () => {
    seedTable();

    await expect(
      liveMcpTools.live_act.handler(context(ALICE), { match_id: MATCH_ID, action_id: 'deadbeef00' })
    ).rejects.toThrow('That action is not legal right now. Call live_legal_actions for the current list.');
    expect((fake.games.get(MATCH_ID) as { version: number }).version).toBe(GAME_VERSION);
  });

  it('refuses a move from a seat that is not on turn', async () => {
    seedTable();

    await expect(
      liveMcpTools.live_act.handler(context(BOB), { match_id: MATCH_ID, action: { type: 'show' } })
    ).rejects.toThrow('It is not your turn.');
  });

  it('refuses a move when the version is stale', async () => {
    seedTable();

    await expect(
      liveMcpTools.live_act.handler(context(ALICE), { match_id: MATCH_ID, action: { type: 'show' }, version: 0 })
    ).rejects.toThrow('The table changed since you read it.');
  });

  it('refuses to send both an action_id and an action', async () => {
    seedTable();

    await expect(
      liveMcpTools.live_act.handler(context(ALICE), {
        match_id: MATCH_ID,
        action_id: 'abc',
        action: { type: 'show' },
      })
    ).rejects.toThrow('Send either action_id or action, not both.');
  });

  it('reports a match that has ended instead of listing moves', async () => {
    seedTable();
    seedMatch({ status: 'ended' });

    await expect(liveMcpTools.live_legal_actions.handler(context(ALICE), { match_id: MATCH_ID })).rejects.toThrow(
      'This match has ended.'
    );
  });
});

describe('live_wait', () => {
  it('returns the table at once with changed set when the version has moved on', async () => {
    seedTable();

    const result = (await liveMcpTools.live_wait.handler(context(ALICE), {
      match_id: MATCH_ID,
      version: GAME_VERSION - 1,
    })) as { changed: boolean; version: number; table: string };

    expect(result.changed).toBe(true);
    expect(result.version).toBe(GAME_VERSION);
    expect(result.table).toContain('your_turn');
  });

  it('returns the table at once with changed false when the version is current', async () => {
    seedTable();

    const result = (await liveMcpTools.live_wait.handler(context(ALICE), {
      match_id: MATCH_ID,
      version: GAME_VERSION,
    })) as { changed: boolean; version: number; table: string };

    expect(result.changed).toBe(false);
    expect(result.version).toBe(GAME_VERSION);
    expect(result.table).toContain('your_turn');
  });

  it('never waits, even when the version has not moved', async () => {
    vi.useFakeTimers();
    try {
      seedTable();

      const pending = liveMcpTools.live_wait.handler(context(ALICE), {
        match_id: MATCH_ID,
        version: GAME_VERSION,
      });
      const settled = vi.fn();
      pending.then(settled);
      await vi.advanceTimersByTimeAsync(0);

      expect(settled).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('live_create_match', () => {
  it('creates an online Least Showdown match when play_mode is online', async () => {
    fake.findUsersByUsername = vi.fn(async () => [{ userId: BOB, username: 'bob', name: 'Bob' }]);

    const result = await liveMcpTools.live_create_match.handler(context(ALICE), {
      players: ['bob'],
      game: 'least-showdown',
      play_mode: 'online',
      deck_count: 2,
    });

    expect(fake.createMatch).toHaveBeenCalledWith(
      ALICE,
      expect.objectContaining({
        gameType: 'other',
        gameLabel: 'Least Showdown',
        playMode: 'online',
        deckCount: 2,
        rankPreference: 'lowest-first',
        players: [BOB],
      })
    );
    expect(result).toMatchObject({ match_id: 'created-id', game: 'least-showdown', play_mode: 'online', deck_count: 2 });
  });

  it('creates a track match by default', async () => {
    fake.findUsersByUsername = vi.fn(async () => [{ userId: BOB, username: 'bob', name: 'Bob' }]);

    const result = await liveMcpTools.live_create_match.handler(context(ALICE), {
      players: ['bob'],
      game: 'uno',
      play_mode: 'track',
    });

    expect(fake.createMatch).toHaveBeenCalledWith(ALICE, expect.objectContaining({ playMode: 'track', gameLabel: 'UNO' }));
    expect(result).toMatchObject({ play_mode: 'track', deck_count: null });
  });

  it('refuses online play for a game the server cannot play live yet', async () => {
    fake.findUsersByUsername = vi.fn(async () => [{ userId: BOB, username: 'bob', name: 'Bob' }]);

    await expect(
      liveMcpTools.live_create_match.handler(context(ALICE), {
        players: ['bob'],
        game: 'least-count',
        play_mode: 'online',
      })
    ).rejects.toThrow('Least Count cannot be played online through MCP yet.');
    expect(fake.createMatch).not.toHaveBeenCalled();
  });

  it('refuses a deck count for a game that uses no decks', async () => {
    fake.findUsersByUsername = vi.fn(async () => [{ userId: BOB, username: 'bob', name: 'Bob' }]);

    await expect(
      liveMcpTools.live_create_match.handler(context(ALICE), {
        players: ['bob'],
        game: 'uno',
        play_mode: 'online',
        deck_count: 2,
      })
    ).rejects.toThrow('deck_count applies only to online games that use decks.');
  });
});

describe('add_player', () => {
  it('invites a friend to a match the caller created', async () => {
    fake.friends.set(ALICE, [{ userId: BOB, username: 'bob', name: 'Bob' }]);
    seedMatch({ roster: [rosterEntry(ALICE, 0)] });

    const result = await liveMcpTools.add_player.handler(context(ALICE), { match_id: MATCH_ID, username: ' Bob ' });

    expect(fake.invitePlayersToMatch).toHaveBeenCalledWith(expect.objectContaining({ userIds: [BOB], invitedBy: ALICE }));
    expect(result).toMatchObject({ status: 'invited', invite_id: 'invite-1', invited: { username: 'bob' } });
  });

  it('refuses a username that is not a friend without revealing whether it exists', async () => {
    await expect(
      liveMcpTools.add_player.handler(context(ALICE), { match_id: MATCH_ID, username: 'stranger' })
    ).rejects.toThrow('No friend has that username.');
    expect(fake.invitePlayersToMatch).not.toHaveBeenCalled();
  });

  it('refuses when someone other than the creator tries to add a player', async () => {
    fake.friends.set(BOB, [{ userId: CAROL, username: 'carol', name: 'Carol' }]);

    await expect(
      liveMcpTools.add_player.handler(context(BOB), { match_id: MATCH_ID, username: 'carol' })
    ).rejects.toBeInstanceOf(MatchServiceError);
    await expect(
      liveMcpTools.add_player.handler(context(BOB), { match_id: MATCH_ID, username: 'carol' })
    ).rejects.toThrow('Forbidden');
    expect(fake.invitePlayersToMatch).not.toHaveBeenCalled();
  });
});

describe('game_rules', () => {
  it('returns the Least Showdown rules as plain text', async () => {
    const text = await liveMcpTools.game_rules.handler(context(ALICE), { game: 'least-showdown' });

    expect(text).toContain('Least Showdown rules');
  });

  it('returns the classic UNO rules as plain text', async () => {
    const text = await liveMcpTools.game_rules.handler(context(ALICE), { game: 'uno' });

    expect(text).toContain('UNO rules');
  });
});
