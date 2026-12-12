import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';
import { toCompactCard } from '@/lib/cards/compactCards';
import { buildShoe } from '@/lib/cards/showdownCards';
import { applyPutDown, applyShow, startRound, type PickSource } from '@/lib/domain/onlineShowdown';
import { buildRoundHistory } from '@/lib/domain/onlineShowdownHistory';
import type { OnlineShowdownRound } from '@/lib/db/collections';
import type { ShowdownReview } from './review';

const store = vi.hoisted(() => {
  type Doc = Record<string, unknown>;
  const state = {
    matches: [] as Doc[],
    onlineRounds: [] as object[],
    liveGames: [] as object[],
    friendsOf: {} as Record<string, string[]>,
    usersByUsername: {} as Record<string, { userId: string; username: string; name: string }>,
    users: {} as Record<string, { name: string; username: string; profilePicUrl: null }>,
  };

  function normalise(value: unknown): unknown {
    if (value instanceof Date) return value.getTime();
    if (value !== null && typeof value === 'object') return String(value);
    return value;
  }

  function conditionHolds(value: unknown, condition: unknown): boolean {
    if (condition === null || typeof condition !== 'object' || condition instanceof Date) {
      return normalise(value) === normalise(condition) || (value == null && condition === null);
    }
    return Object.entries(condition as Record<string, unknown>).every(([operator, operand]) => {
      if (operator === '$in') {
        return (operand as unknown[]).some((item) => normalise(item) === normalise(value));
      }
      throw new Error(`Unsupported operator ${operator}`);
    });
  }

  function matchesFilter(doc: Doc, filter: Record<string, unknown>): boolean {
    return Object.entries(filter).every(([key, condition]) => {
      if (key === '$and') {
        return (condition as Record<string, unknown>[]).every((clause) => matchesFilter(doc, clause));
      }
      if (key === '$or') return true;
      return conditionHolds(doc[key], condition);
    });
  }

  function fakeCollection(getDocs: () => object[]) {
    const cursorOf = (docs: object[]) => {
      const cursor = {
        sort: () => cursor,
        toArray: async () => docs,
      };
      return cursor;
    };
    return {
      find: (filter: Record<string, unknown> = {}) =>
        cursorOf(getDocs().filter((doc) => matchesFilter(doc as Doc, filter))),
      createIndex: async () => 'index',
    };
  }

  return { state, fakeCollection, liveGamesRead: vi.fn() };
});

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => store.fakeCollection(() => store.state.matches),
  getOnlineShowdownRounds: async () => store.fakeCollection(() => store.state.onlineRounds),
  getOnlineShowdownGames: async () => {
    store.liveGamesRead();
    return store.fakeCollection(() => store.state.liveGames);
  },
}));

vi.mock('@/lib/stats/friends', () => ({
  viewerAndFriendIds: async (viewerId: string) => store.state.friendsOf[viewerId] ?? [viewerId],
}));

vi.mock('@/lib/stats/identities', () => ({
  UNKNOWN_IDENTITY: { name: 'Unknown', username: '', profilePicUrl: null },
  loadIdentities: async (userIds: string[]) =>
    new Map(userIds.filter((id) => store.state.users[id]).map((id) => [id, store.state.users[id]])),
}));

vi.mock('@/lib/matches/service', () => ({
  findUsersByUsername: async (usernames: string[]) =>
    usernames.flatMap((username) => {
      const found = store.state.usersByUsername[username];
      return found ? [found] : [];
    }),
}));

const { analysisMcpTools } = await import('./tools');

const VIEWER = 'viewer-id';
const OPPONENT = 'opponent-id';
const THIRD = 'third-id';
const STRANGER = 'stranger-id';
const STRANGER_RIVAL = 'stranger-rival-id';
const NOW = new Date('2026-12-08T10:00:00Z');
const NOT_FOUND_MESSAGE = 'Match not found, or you cannot view it.';
const DECK_SUFFIX = '.0';
const SCRIPTED_DEAL_ORDER = ['KS', '9S', '2C', '9C', 'AH', '8D', '3D', '8S', '4C', '9H', '5H', '8H', '6D', '7C'];
const SCRIPTED_JOKER = 'QC';
const SCRIPTED_FIRST_OPEN = '2H';
const SCRIPTED_CLOSED_TOP = ['AS', 'AD', '2D'];
const HIDDEN_CARDS = ['QD', 'JC'];
const CONTEXT = { userId: VIEWER, origin: 'https://app.test' };

interface ReviewArgs {
  player?: string;
  game: 'least-showdown';
  since?: string;
  until?: string;
  matchIds?: string[];
  topN: number;
}

const DEFAULT_ARGS: ReviewArgs = { game: 'least-showdown', topN: 10 };

type ReviewResponse = ShowdownReview & {
  player: { username: string; name: string };
  window: { since: string | null; until: string | null };
};

async function reviewWith(args: Partial<ReviewArgs> = {}): Promise<ReviewResponse> {
  const result = await analysisMcpTools.showdown_review.handler(CONTEXT, { ...DEFAULT_ARGS, ...args });
  return result as ReviewResponse;
}

function scriptedShoe() {
  const scripted = [...SCRIPTED_DEAL_ORDER, SCRIPTED_JOKER, SCRIPTED_FIRST_OPEN, ...SCRIPTED_CLOSED_TOP];
  const rest = buildShoe(1).filter((code) => !scripted.includes(toCompactCard(code)));
  return [...scripted.map((card) => `${card}${DECK_SUFFIX}`), ...rest];
}

function putDown(table: ReturnType<typeof startRound>, playerId: string, card: string, pick: PickSource) {
  return applyPutDown(table, playerId, { discard: [`${card}${DECK_SUFFIX}`], pick }, () => 0);
}

function completedRound(matchId: string, seats: [string, string]): OnlineShowdownRound {
  let table = startRound({ round: 1, dealNumber: 1, decks: 1, seats, shuffledDeck: scriptedShoe() });
  table = putDown(table, seats[0], '2C', 'open');
  table = putDown(table, seats[1], '9S', 'closed');
  table = putDown(table, seats[0], '6D', 'closed');
  table = putDown(table, seats[1], '9C', 'closed');
  table = applyShow(table, seats[0]);
  return buildRoundHistory({ matchId, dealNumber: 1, table, outcome: 'show', now: NOW });
}

function matchDoc(id: ObjectId, creatorId: string, rosterIds: string[]) {
  return {
    _id: id,
    name: 'Least Showdown night',
    creatorId,
    creatorRole: 'score-and-play',
    rankPreference: 'lowest-first',
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'online',
    status: 'ended',
    deletedAt: null,
    tiebreakers: [],
    roster: rosterIds.map((userId) => ({ userId, userName: userId, joinedAtRound: 1, status: 'active' })),
    spectators: [],
    roundsPlayed: 1,
    version: 1,
    createdAt: new Date('2026-03-01T10:00:00Z'),
    endedAt: new Date('2026-03-01T11:00:00Z'),
    standings: [],
  };
}

const MY_MATCH = new ObjectId();
const STRANGER_MATCH = new ObjectId();
const THIRD_MATCH = new ObjectId();
const LIVE_MATCH = new ObjectId();

beforeEach(() => {
  store.state.friendsOf = {};
  store.state.matches = [
    matchDoc(MY_MATCH, VIEWER, [OPPONENT]),
    matchDoc(STRANGER_MATCH, STRANGER, [STRANGER_RIVAL]),
    matchDoc(THIRD_MATCH, VIEWER, []),
    matchDoc(LIVE_MATCH, VIEWER, [OPPONENT]),
  ];
  store.state.onlineRounds = [
    completedRound(MY_MATCH.toHexString(), [VIEWER, OPPONENT]),
    completedRound(STRANGER_MATCH.toHexString(), [STRANGER, STRANGER_RIVAL]),
    completedRound(THIRD_MATCH.toHexString(), [VIEWER, THIRD]),
  ];
  store.state.liveGames = [];
  store.state.usersByUsername = {
    opponent: { userId: OPPONENT, username: 'opponent', name: 'Opponent' },
    third: { userId: THIRD, username: 'third', name: 'Third' },
    stranger: { userId: STRANGER, username: 'stranger', name: 'Stranger' },
  };
  store.state.users = {
    [VIEWER]: { name: 'Viewer', username: 'viewer', profilePicUrl: null },
    [THIRD]: { name: 'Third', username: 'third', profilePicUrl: null },
  };
  store.liveGamesRead.mockClear();
});

describe('showdown_review', () => {
  it('summarises the caller shows and draws in a match they can view', async () => {
    const review = await reviewWith({ matchIds: [MY_MATCH.toHexString()] });

    expect(review.player).toEqual({ username: 'viewer', name: 'Viewer' });
    expect(review.summary).toMatchObject({
      rounds_played: 1,
      shows_called: 1,
      correct_shows: 1,
      wrong_shows: 0,
      show_success_rate: 1,
      avg_show_lap: 3,
      open_pile_draws: 1,
      deck_draws: 1,
      missed_winning_shows: 2,
    });
  });

  it('leaves out a stranger match from the caller review', async () => {
    const review = await reviewWith();

    expect(review.summary.rounds_played).toBe(2);
    expect(review.mistakes.map((entry) => entry.match_id)).not.toContain(STRANGER_MATCH.toHexString());
  });

  it('reviews another player only in matches both players can view', async () => {
    const review = await reviewWith({ player: 'third' });

    expect(review.player.username).toBe('third');
    expect(review.summary.rounds_played).toBe(0);
    expect(review.mistakes).toEqual([]);
  });

  it('reviews a co-player in a match both can view, from their own seat', async () => {
    const review = await reviewWith({ player: 'opponent', matchIds: [MY_MATCH.toHexString()] });

    expect(review.summary).toMatchObject({
      rounds_played: 1,
      shows_called: 0,
      open_pile_draws: 0,
      deck_draws: 2,
    });
  });

  it('reviews a stranger as nothing when the caller cannot view their matches', async () => {
    const review = await reviewWith({ player: 'stranger' });

    expect(review.summary.rounds_played).toBe(0);
  });

  it('rejects a requested match the caller cannot view with the not-found message', async () => {
    await expect(reviewWith({ matchIds: [STRANGER_MATCH.toHexString()] })).rejects.toThrow(NOT_FOUND_MESSAGE);
  });

  it('sorts mistakes by regret and caps them at topN', async () => {
    const all = await reviewWith({ matchIds: [MY_MATCH.toHexString()], topN: 10 });
    const capped = await reviewWith({ matchIds: [MY_MATCH.toHexString()], topN: 1 });

    expect(all.mistakes.map((entry) => entry.regret)).toEqual([8, 4]);
    expect(all.mistakes.map((entry) => entry.move_index)).toEqual([0, 2]);
    expect(capped.mistakes).toHaveLength(1);
    expect(capped.mistakes[0]).toMatchObject({
      match_id: MY_MATCH.toHexString(),
      deal_number: 1,
      move_index: 0,
      regret: 8,
      phase: 'early',
    });
    expect(capped.mistakes[0].best_move).toContain('Put down');
  });

  it('lists missed winning Shows with the hand total and the lowest rival total', async () => {
    const review = await reviewWith({ matchIds: [MY_MATCH.toHexString()] });

    expect(review.missedShows.map((entry) => entry.move_index)).toEqual([0, 2]);
    for (const entry of review.missedShows) {
      expect(entry.lowest_other_total).toBeGreaterThan(entry.hand_total);
    }
  });

  it('returns a sample warning with no strengths or weaknesses for a small sample', async () => {
    const review = await reviewWith({ matchIds: [MY_MATCH.toHexString()] });

    expect(review.sample).not.toBeNull();
    expect(review.strengths).toEqual([]);
    expect(review.weaknesses).toEqual([]);
  });

  it('applies the until window to round end times', async () => {
    const review = await reviewWith({ until: '2020-01-01' });

    expect(review.summary.rounds_played).toBe(0);
    expect(review.window).toEqual({ since: null, until: '2020-01-01' });
  });

  it('never reads the live table, so a hand still in play never appears', async () => {
    store.state.liveGames = [
      {
        _id: LIVE_MATCH.toHexString(),
        version: 3,
        table: { hands: { [VIEWER]: ['QDX1', 'JCX2'], [OPPONENT]: ['KD'] } },
      },
    ];

    const review = await reviewWith();
    const text = JSON.stringify(review);

    expect(store.liveGamesRead).not.toHaveBeenCalled();
    for (const card of HIDDEN_CARDS) expect(text).not.toContain(card);
  });
});
