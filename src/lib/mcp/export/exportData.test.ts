import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObjectId } from 'mongodb';
import { ALL_MILESTONES } from '@/lib/domain/milestones';

const store = vi.hoisted(() => {
  type Doc = Record<string, unknown>;
  const state = {
    matches: [] as Doc[],
    scores: [] as Doc[],
    onlineRounds: [] as Doc[],
    playerStats: [] as Doc[],
    friendsOf: {} as Record<string, string[]>,
    users: {} as Record<string, { name: string; username: string; profilePicUrl: null }>,
    liveStoreReads: 0,
  };

  function normalise(value: unknown): unknown {
    if (value instanceof Date) return value.getTime();
    if (value !== null && typeof value === 'object') return String(value);
    return value;
  }

  function isOperatorObject(condition: unknown): condition is Record<string, unknown> {
    return (
      condition !== null &&
      typeof condition === 'object' &&
      !(condition instanceof Date) &&
      Object.keys(condition).some((key) => key.startsWith('$'))
    );
  }

  function conditionHolds(value: unknown, condition: unknown): boolean {
    if (!isOperatorObject(condition))
      return normalise(value) === normalise(condition) || (value == null && condition === null);
    return Object.entries(condition).every(([operator, operand]) => {
      if (operator === '$gte')
        return (normalise(value) as number) >= (normalise(operand) as number);
      if (operator === '$in')
        return (operand as unknown[]).some((item) => normalise(item) === normalise(value));
      throw new Error(`Unsupported operator ${operator}`);
    });
  }

  function matchesFilter(doc: Doc, filter: Record<string, unknown>): boolean {
    return Object.entries(filter).every(([key, condition]) => {
      if (key === '$and')
        return (condition as Record<string, unknown>[]).every((clause) =>
          matchesFilter(doc, clause)
        );
      if (key === '$or') return true;
      return conditionHolds(doc[key], condition);
    });
  }

  function cursorOf(docs: Doc[]) {
    let working = docs;
    const cursor = {
      sort: () => cursor,
      limit: (count: number) => {
        working = working.slice(0, count);
        return cursor;
      },
      toArray: async () => working,
    };
    return cursor;
  }

  function fakeCollection(getDocs: () => Doc[]) {
    return {
      find: (filter: Record<string, unknown> = {}) =>
        cursorOf(getDocs().filter((doc) => matchesFilter(doc, filter))),
      findOne: async (filter: Record<string, unknown> = {}) =>
        getDocs().find((doc) => matchesFilter(doc, filter)) ?? null,
      createIndex: async () => 'index',
    };
  }

  return { state, fakeCollection };
});

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => store.fakeCollection(() => store.state.matches),
  getScores: async () => store.fakeCollection(() => store.state.scores),
  getOnlineShowdownRounds: async () => store.fakeCollection(() => store.state.onlineRounds),
  getPlayerStats: async () => store.fakeCollection(() => store.state.playerStats),
  getLiveGames: async () => {
    store.state.liveStoreReads += 1;
    return store.fakeCollection(() => []);
  },
  getOnlineShowdownGames: async () => {
    store.state.liveStoreReads += 1;
    return store.fakeCollection(() => []);
  },
}));

vi.mock('@/lib/stats/friends', () => ({
  viewerAndFriendIds: async (viewerId: string) => store.state.friendsOf[viewerId] ?? [viewerId],
}));

vi.mock('@/lib/stats/identities', () => ({
  loadIdentities: async (userIds: string[]) =>
    new Map(
      Array.from(new Set(userIds))
        .filter((id) => store.state.users[id])
        .map((id) => [id, store.state.users[id]])
    ),
}));

const { exportData } = await import('./exportData');
const { McpToolError } = await import('@/lib/mcp/errors');
const { encodeCursor } = await import('./cursor');

const VIEWER = 'viewer-id';
const FRIEND = 'friend-id';
const OTHER = 'other-id';
const STRANGER = 'stranger-id';
const HIDDEN_PLAYER = 'secret-id';

const BASE_EXPORT = { game: 'all', matchId: null, since: null, limit: 500, cursor: null } as const;

function makeMatch(overrides: Record<string, unknown>) {
  return {
    _id: new ObjectId(),
    name: 'Card night',
    nameLower: 'card night',
    creatorId: VIEWER,
    creatorRole: 'score-and-play',
    rankPreference: 'lowest-first',
    gameType: 'least-count',
    gameLabel: null,
    status: 'ended',
    deletedAt: null,
    tiebreakers: [],
    roster: [],
    spectators: [],
    roundsPlayed: 2,
    version: 1,
    createdAt: new Date('2026-03-01T10:00:00Z'),
    endedAt: new Date('2026-03-01T11:00:00Z'),
    standings: [],
    ...overrides,
  };
}

function rosterOf(...userIds: string[]) {
  return userIds.map((userId) => ({
    userId,
    userName: userId,
    joinedAtRound: 1,
    status: 'active',
    dnfAfterRound: null,
    order: 0,
  }));
}

function scoreOf(matchId: ObjectId, round: number, playerId: string, value: number) {
  return {
    matchId: matchId.toString(),
    round,
    playerId,
    value,
    enteredBy: playerId,
    enteredAt: new Date('2026-03-01T10:30:00Z'),
    editHistory: [],
  };
}

function csvLines(csv: string): string[] {
  return csv.split('\n');
}

describe('exportData privacy and scope', () => {
  let ownMatch: ReturnType<typeof makeMatch>;
  let friendMatch: ReturnType<typeof makeMatch>;
  let strangerMatch: ReturnType<typeof makeMatch>;

  beforeEach(() => {
    store.state.liveStoreReads = 0;
    store.state.friendsOf = { [VIEWER]: [VIEWER, FRIEND] };
    store.state.users = {
      [VIEWER]: { name: 'Vera', username: 'vera', profilePicUrl: null },
      [FRIEND]: { name: 'Fred', username: 'fred', profilePicUrl: null },
      [OTHER]: { name: 'Oscar', username: 'oscar', profilePicUrl: null },
      [STRANGER]: { name: 'Sam', username: 'sam-stranger', profilePicUrl: null },
      [HIDDEN_PLAYER]: { name: 'Hidden', username: 'secret-user', profilePicUrl: null },
    };

    ownMatch = makeMatch({
      creatorId: VIEWER,
      roster: rosterOf(VIEWER, FRIEND),
      standings: [
        {
          playerId: VIEWER,
          position: 1,
          total: 10,
          gamesWon: 1,
          roundsPlayed: 2,
          isDnf: false,
          isSharedPosition: false,
        },
        {
          playerId: FRIEND,
          position: 2,
          total: 20,
          gamesWon: 1,
          roundsPlayed: 2,
          isDnf: false,
          isSharedPosition: false,
        },
      ],
    });
    friendMatch = makeMatch({
      creatorId: FRIEND,
      roster: rosterOf(FRIEND, OTHER),
      standings: [
        {
          playerId: FRIEND,
          position: 1,
          total: 7,
          gamesWon: 1,
          roundsPlayed: 1,
          isDnf: false,
          isSharedPosition: false,
        },
        {
          playerId: OTHER,
          position: 2,
          total: 9,
          gamesWon: 0,
          roundsPlayed: 1,
          isDnf: false,
          isSharedPosition: false,
        },
      ],
      roundsPlayed: 1,
    });
    strangerMatch = makeMatch({
      creatorId: STRANGER,
      roster: rosterOf(STRANGER, HIDDEN_PLAYER),
      standings: [
        {
          playerId: STRANGER,
          position: 1,
          total: 1,
          gamesWon: 1,
          roundsPlayed: 1,
          isDnf: false,
          isSharedPosition: false,
        },
        {
          playerId: HIDDEN_PLAYER,
          position: 2,
          total: 2,
          gamesWon: 0,
          roundsPlayed: 1,
          isDnf: false,
          isSharedPosition: false,
        },
      ],
      roundsPlayed: 1,
    });
    store.state.matches = [ownMatch, friendMatch, strangerMatch];
    store.state.scores = [
      scoreOf(ownMatch._id, 1, VIEWER, 10),
      scoreOf(ownMatch._id, 1, FRIEND, 20),
      scoreOf(ownMatch._id, 2, VIEWER, 5),
      scoreOf(ownMatch._id, 2, FRIEND, 7),
      scoreOf(friendMatch._id, 1, FRIEND, 3),
      scoreOf(friendMatch._id, 1, OTHER, 4),
      scoreOf(strangerMatch._id, 1, STRANGER, 1),
      scoreOf(strangerMatch._id, 1, HIDDEN_PLAYER, 2),
    ].sort((a, b) => a.matchId.localeCompare(b.matchId) || a.round - b.round);
    store.state.onlineRounds = [
      {
        _id: `${strangerMatch._id.toString()}:1`,
        matchId: strangerMatch._id.toString(),
        dealNumber: 1,
        round: 1,
        decks: 2,
        outcome: 'show',
        jokerRank: '7',
        firstOpenCard: 'JD',
        firstPlayerId: STRANGER,
        players: [
          {
            userId: STRANGER,
            seat: 0,
            initialHand: '',
            initialTotal: 0,
            finalHand: '',
            finalTotal: 0,
            lapTotals: [],
            score: 0,
            calledShow: true,
          },
          {
            userId: HIDDEN_PLAYER,
            seat: 1,
            initialHand: '',
            initialTotal: 0,
            finalHand: '',
            finalTotal: 0,
            lapTotals: [],
            score: 0,
            calledShow: false,
          },
        ],
        laps: 0,
        show: { userId: STRANGER, lap: 0, total: 0, lowestOtherTotal: 1, correct: true, margin: 1 },
        moveCount: 1,
        moves: ['0*'],
      },
    ];
    store.state.playerStats = [
      {
        userId: VIEWER,
        rating: 1200,
        peakRating: 1250,
        ratedMatches: 2,
        matchesPlayed: 2,
        matchWins: 1,
        gamesWon: 1,
        gamesPlayed: 2,
        winPct: 0.5,
        podiums: { first: 1, second: 0, third: 0 },
        averageRank: 1.5,
        ratingsByGame: {},
        streaks: {
          longestGameStreak: 1,
          currentGameStreak: 0,
          gameStreakCounts: { 3: 0, 4: 0, 5: 0, 6: 0 },
          longestMatchStreak: 1,
          currentMatchStreak: 0,
          longestDayStreak: 1,
          currentDayStreak: 0,
          lastActiveDay: null,
        },
        milestones: [{ id: ALL_MILESTONES[0].id, achievedAt: new Date('2026-03-01T11:00:00Z') }],
        updatedAt: new Date(),
      },
      {
        userId: FRIEND,
        rating: 1700,
        peakRating: 1700,
        ratedMatches: 9,
        matchesPlayed: 9,
        matchWins: 5,
        gamesWon: 9,
        gamesPlayed: 20,
        winPct: 0.45,
        podiums: { first: 5, second: 2, third: 1 },
        averageRank: 1.2,
        ratingsByGame: {},
        streaks: {
          longestGameStreak: 1,
          currentGameStreak: 0,
          gameStreakCounts: { 3: 0, 4: 0, 5: 0, 6: 0 },
          longestMatchStreak: 1,
          currentMatchStreak: 0,
          longestDayStreak: 1,
          currentDayStreak: 0,
          lastActiveDay: null,
        },
        milestones: [],
        updatedAt: new Date(),
      },
    ];
  });

  const MATCH_DATASETS = [
    'matches',
    'rounds',
    'standings',
    'online_deals',
    'online_moves',
    'move_quality',
  ] as const;

  it('lists rounds only for matches the viewer can view', async () => {
    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'rounds' });

    expect(page.rows).toBe(6);
    expect(page.csv).not.toContain(strangerMatch._id.toString());
    expect(page.csv).not.toContain('sam-stranger');
    expect(page.csv).not.toContain('secret-user');
  });

  it('never mentions a match the viewer cannot view in any dataset', async () => {
    const strangerId = strangerMatch._id.toString();
    for (const dataset of [...MATCH_DATASETS, 'records', 'player_stats', 'milestones'] as const) {
      const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset });
      expect(page.csv, dataset).not.toContain(strangerId);
      expect(page.csv, dataset).not.toContain('sam-stranger');
      expect(page.csv, dataset).not.toContain('secret-user');
    }
  });

  it('shows the viewer their own role in each match, including a friend-only match', async () => {
    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'matches' });
    const [header, ...rows] = csvLines(page.csv);
    const roleIndex = header.split(',').indexOf('your_role');

    const roleByMatch = new Map(
      rows.map((line) => [line.split(',')[0], line.split(',')[roleIndex]])
    );
    expect(roleByMatch.get(ownMatch._id.toString())).toBe('creator');
    expect(roleByMatch.get(friendMatch._id.toString())).toBe('viewer');
    expect(roleByMatch.has(strangerMatch._id.toString())).toBe(false);
  });

  it('answers a match the viewer cannot see with the same error as a missing match', async () => {
    const call = exportData({
      ...BASE_EXPORT,
      viewerId: VIEWER,
      dataset: 'rounds',
      matchId: strangerMatch._id.toString(),
    });
    await expect(call).rejects.toBeInstanceOf(McpToolError);
    await expect(call).rejects.toThrow('Match not found, or you cannot view it.');
  });

  it('rejects a malformed match id with the same error', async () => {
    await expect(
      exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'rounds', matchId: 'not-an-id' })
    ).rejects.toThrow('Match not found, or you cannot view it.');
  });

  it('never reads a live table or online game store, so no other player hand can leave the server', async () => {
    for (const dataset of [...MATCH_DATASETS, 'records', 'player_stats', 'milestones'] as const) {
      await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset });
    }
    expect(store.state.liveStoreReads).toBe(0);
  });

  it('lists record holders drawn from the visible matches', async () => {
    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'records' });

    expect(page.rows).toBeGreaterThan(0);
    expect(page.csv).toContain('vera');
    expect(page.csv).not.toContain('sam-stranger');
  });

  it('exports only the viewer stats document, never a co-player stats row', async () => {
    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'player_stats' });

    expect(page.csv).toContain('1200');
    expect(page.csv).not.toContain('1700');
  });

  it('ends the player_stats header with the rating uncertainty and rated rounds columns', async () => {
    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'player_stats' });
    const header = csvLines(page.csv)[0].split(',');

    expect(header.slice(-2)).toEqual(['rating_uncertainty', 'rated_rounds']);
  });

  it('keeps the online deal columns free of hand contents', async () => {
    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'online_deals' });
    const header = csvLines(page.csv)[0];

    expect(header).not.toMatch(/hand|deck_order|initial|final/);
  });
});

describe('exportData contents and paging', () => {
  beforeEach(() => {
    store.state.liveStoreReads = 0;
    store.state.friendsOf = {};
    store.state.users = {
      [VIEWER]: { name: 'Vera', username: 'vera', profilePicUrl: null },
      [FRIEND]: { name: 'Fred', username: 'fred', profilePicUrl: null },
      [OTHER]: { name: 'Oscar', username: 'oscar', profilePicUrl: null },
    };
    store.state.matches = [];
    store.state.scores = [];
    store.state.onlineRounds = [];
    store.state.playerStats = [];
  });

  it('returns only the header and no next cursor when the viewer has no matches', async () => {
    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'rounds' });

    expect(page).toEqual({
      csv: 'match_id,round,player_username,score,wrong_show,entered_at',
      nextCursor: null,
      rows: 0,
    });
  });

  it('pages across match batches without losing or repeating a row', async () => {
    const matchCount = 25;
    for (let index = 0; index < matchCount; index += 1) {
      const match = makeMatch({
        creatorId: VIEWER,
        roster: rosterOf(VIEWER, FRIEND),
        roundsPlayed: 3,
      });
      store.state.matches.push(match);
      for (let round = 1; round <= 3; round += 1) {
        store.state.scores.push(scoreOf(match._id, round, VIEWER, round * 10 + index));
      }
    }

    const everything = await exportData({
      ...BASE_EXPORT,
      viewerId: VIEWER,
      dataset: 'rounds',
      limit: 1000,
    });
    expect(everything.rows).toBe(matchCount * 3);
    expect(everything.nextCursor).toBeNull();

    const pageRows: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page = await exportData({
        ...BASE_EXPORT,
        viewerId: VIEWER,
        dataset: 'rounds',
        limit: 7,
        cursor,
      });
      pages += 1;
      pageRows.push(...csvLines(page.csv).slice(1));
      cursor = page.nextCursor;
    } while (cursor !== null && pages < 100);

    expect(pages).toBeGreaterThan(1);
    expect(pageRows).toEqual(csvLines(everything.csv).slice(1));
  });

  it('pages match-scoped datasets with a cursor that resumes mid-match', async () => {
    const match = makeMatch({
      creatorId: VIEWER,
      roster: rosterOf(VIEWER, FRIEND),
      roundsPlayed: 2,
    });
    store.state.matches.push(match);
    store.state.scores.push(scoreOf(match._id, 1, VIEWER, 1), scoreOf(match._id, 1, FRIEND, 2));
    store.state.scores.push(scoreOf(match._id, 2, VIEWER, 3), scoreOf(match._id, 2, FRIEND, 4));

    const first = await exportData({
      ...BASE_EXPORT,
      viewerId: VIEWER,
      dataset: 'rounds',
      limit: 3,
    });
    expect(first.rows).toBe(3);
    expect(first.nextCursor).not.toBeNull();

    const second = await exportData({
      ...BASE_EXPORT,
      viewerId: VIEWER,
      dataset: 'rounds',
      limit: 3,
      cursor: first.nextCursor,
    });
    expect(second.rows).toBe(1);
    expect(second.nextCursor).toBeNull();
    expect(csvLines(second.csv)[1]).toContain(',2,fred,4,');
  });

  it('rejects a cursor it did not issue', async () => {
    await expect(
      exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'rounds', cursor: 'garbage' })
    ).rejects.toBeInstanceOf(McpToolError);
  });

  it('filters by game key and keeps other games out', async () => {
    const countMatch = makeMatch({
      creatorId: VIEWER,
      roster: rosterOf(VIEWER),
      gameType: 'least-count',
      roundsPlayed: 1,
    });
    const showdownMatch = makeMatch({
      creatorId: VIEWER,
      roster: rosterOf(VIEWER),
      gameType: 'other',
      gameLabel: 'Least Showdown',
      roundsPlayed: 1,
    });
    store.state.matches = [countMatch, showdownMatch];
    store.state.scores = [
      scoreOf(countMatch._id, 1, VIEWER, 4),
      scoreOf(showdownMatch._id, 1, VIEWER, 9),
    ];

    const showdown = await exportData({
      ...BASE_EXPORT,
      viewerId: VIEWER,
      dataset: 'matches',
      game: 'least-showdown',
    });
    expect(showdown.rows).toBe(1);
    expect(showdown.csv).toContain(showdownMatch._id.toString());
    expect(showdown.csv).not.toContain(countMatch._id.toString());

    const others = await exportData({
      ...BASE_EXPORT,
      viewerId: VIEWER,
      dataset: 'matches',
      game: 'other',
    });
    expect(others.rows).toBe(0);
  });

  it('keeps only matches created on or after since', async () => {
    const old = makeMatch({
      creatorId: VIEWER,
      roster: rosterOf(VIEWER),
      createdAt: new Date('2025-01-01T00:00:00Z'),
    });
    const recent = makeMatch({
      creatorId: VIEWER,
      roster: rosterOf(VIEWER),
      createdAt: new Date('2026-06-01T00:00:00Z'),
    });
    store.state.matches = [old, recent];

    const page = await exportData({
      ...BASE_EXPORT,
      viewerId: VIEWER,
      dataset: 'matches',
      since: new Date('2026-01-01T00:00:00Z'),
    });
    expect(page.csv).toContain(recent._id.toString());
    expect(page.csv).not.toContain(old._id.toString());
  });

  it('names players in online moves and decodes a pick-two penalty', async () => {
    const match = makeMatch({
      creatorId: VIEWER,
      roster: rosterOf(VIEWER, FRIEND, OTHER),
      roundsPlayed: 1,
    });
    store.state.matches = [match];
    store.state.onlineRounds = [
      {
        _id: `${match._id.toString()}:1`,
        matchId: match._id.toString(),
        dealNumber: 1,
        round: 1,
        decks: 2,
        outcome: 'show',
        jokerRank: '7',
        firstOpenCard: 'JD',
        firstPlayerId: VIEWER,
        players: [
          { userId: VIEWER, seat: 0 },
          { userId: FRIEND, seat: 1 },
          { userId: OTHER, seat: 2 },
        ],
        laps: 1,
        show: null,
        moveCount: 2,
        moves: ['27Hc2D!0KS3C', '1*'],
      },
    ];

    const page = await exportData({ ...BASE_EXPORT, viewerId: VIEWER, dataset: 'online_moves' });
    const [header, firstMove, showMove] = csvLines(page.csv);
    const columns = header.split(',');
    const cell = (line: string, name: string) => line.split(',')[columns.indexOf(name)];

    expect(cell(firstMove, 'seat_username')).toBe('oscar');
    expect(cell(firstMove, 'put_down')).toBe('7H');
    expect(cell(firstMove, 'pick')).toBe('closed');
    expect(cell(firstMove, 'got')).toBe('2D');
    expect(cell(firstMove, 'penalty_target_username')).toBe('vera');
    expect(cell(firstMove, 'penalty_cards')).toBe('KS3C');
    expect(cell(showMove, 'seat_username')).toBe('fred');
    expect(cell(showMove, 'pick')).toBe('show');
  });
});
