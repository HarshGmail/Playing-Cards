import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId, type Collection } from 'mongodb';
import type { LiveGameDoc } from '@/lib/db/collections';
import { leastShowdownEngine } from './leastShowdown/engine';
import {
  cancelLiveRound,
  dealLiveRound,
  dismissCoachStep,
  endLiveDemo,
  playLiveMove,
  pollLiveGame,
  skipLiveDemo,
  startLiveDemo,
  type LiveGameStore,
  type LiveRequest,
} from './service';

const { findMatch, persistRoundScores, completeRoundRecording, roundEnded, FakeMatchServiceError } =
  vi.hoisted(() => {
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
      findMatch: vi.fn(),
      persistRoundScores: vi.fn(),
      completeRoundRecording: vi.fn(),
      roundEnded: vi.fn(async (_input: unknown) => undefined),
      FakeMatchServiceError,
    };
  });

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne: findMatch }),
}));
vi.mock('@/lib/matches/service', () => ({
  MatchServiceError: FakeMatchServiceError,
  persistRoundScores: (input: unknown) => persistRoundScores(input),
  completeRoundRecording: (persisted: unknown) => completeRoundRecording(persisted),
}));
vi.mock('@/lib/api/viewableMatch', () => ({
  canWatchMatch: async () => true,
}));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));

const MATCH_ID = '64b000000000000000000001';
const HOST = 'a'.repeat(24);
const GUEST = 'b'.repeat(24);

let stored: LiveGameDoc | null = null;

const games = {
  findOne: vi.fn(async () => stored),
  findOneAndReplace: vi.fn(async (filter: { version: number }, replacement: LiveGameDoc) => {
    const currentVersion = stored?.version ?? 0;
    if (filter.version !== currentVersion) return null;
    stored = replacement;
    return replacement;
  }),
};

const store: LiveGameStore = {
  engine: leastShowdownEngine,
  collection: async () => games as unknown as Collection<LiveGameDoc>,
  onRoundEnded: (input) => roundEnded(input),
};

function rosterEntry(userId: string, order: number) {
  return {
    userId,
    userName: userId.slice(0, 4),
    joinedAtRound: 1,
    status: 'active',
    dnfAfterRound: null,
    order,
  };
}

function matchDoc() {
  return {
    _id: new ObjectId(MATCH_ID),
    creatorId: HOST,
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'online',
    deckCount: 1,
    roster: [rosterEntry(HOST, 0), rosterEntry(GUEST, 1)],
    roundsPlayed: 0,
    status: 'active',
    deletedAt: null,
  };
}

function request(userId: string, expectedVersion: number): LiveRequest {
  return { matchId: MATCH_ID, userId, expectedVersion };
}

async function errorCodeOf(action: () => Promise<unknown>): Promise<string | null> {
  try {
    await action();
    return null;
  } catch (err) {
    return (err as { code?: string }).code ?? null;
  }
}

function currentVersion(): number {
  return stored?.version ?? 0;
}

beforeEach(() => {
  vi.clearAllMocks();
  stored = null;
  findMatch.mockResolvedValue(matchDoc());
  persistRoundScores.mockImplementation(async (input) => ({ submitted: input, ...input }));
  completeRoundRecording.mockResolvedValue(undefined);
});

describe('demo rounds', () => {
  it('never record scores, notify, or write history, even when shown', async () => {
    await startLiveDemo(store, request(HOST, 0));
    const played = await playLiveMove(store, {
      ...request(HOST, currentVersion()),
      move: { type: 'put-down', discard: ['JS.0'], pick: 'closed' },
    });
    const shown = await playLiveMove(store, {
      ...request(HOST, played.version),
      move: { type: 'show' },
    });

    expect(shown.phase).toBe('revealed');
    expect(shown.roundRecorded).toBe(false);
    expect(persistRoundScores).not.toHaveBeenCalled();
    expect(completeRoundRecording).not.toHaveBeenCalled();
    expect(roundEnded).not.toHaveBeenCalled();
    expect(stored?.roundRecorded).toBe(false);
    expect(stored?.demo?.round).toBe(true);
  });

  it('stays unrecorded when the first real deal replaces it', async () => {
    await startLiveDemo(store, request(HOST, 0));
    const played = await playLiveMove(store, {
      ...request(HOST, currentVersion()),
      move: { type: 'put-down', discard: ['JS.0'], pick: 'closed' },
    });
    await playLiveMove(store, { ...request(HOST, played.version), move: { type: 'show' } });

    const dealt = await dealLiveRound(store, request(HOST, currentVersion()));

    expect(dealt.phase).toBe('playing');
    expect(persistRoundScores).not.toHaveBeenCalled();
    expect(stored?.demo?.round).toBe(false);
    expect(stored?.dealCount).toBe(2);
  });

  it('is discarded by the host without any record', async () => {
    await startLiveDemo(store, request(HOST, 0));
    const ended = await endLiveDemo(store, request(HOST, currentVersion()));

    expect(ended.phase).toBe('idle');
    expect(persistRoundScores).not.toHaveBeenCalled();
    expect(roundEnded).not.toHaveBeenCalled();
  });

  it('is never offered again once skipped', async () => {
    const skipped = await skipLiveDemo(store, request(HOST, 0));
    expect(skipped.demo.offered).toBe(false);
    expect(await errorCodeOf(() => startLiveDemo(store, request(HOST, currentVersion())))).toBe(
      'DEMO_UNAVAILABLE'
    );
  });
});

describe('real rounds', () => {
  it('record once when the round is shown', async () => {
    await dealLiveRound(store, request(HOST, 0));
    const shown = await playLiveMove(store, {
      ...request(HOST, currentVersion()),
      move: { type: 'show' },
    });

    expect(shown.phase).toBe('revealed');
    expect(persistRoundScores).toHaveBeenCalledTimes(1);
    expect(persistRoundScores.mock.calls[0][0]).toMatchObject({
      enteredBy: HOST,
      clientRoundId: `online-${MATCH_ID}-1`,
    });
    expect(roundEnded).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'ended' }));
    expect(stored?.roundRecorded).toBe(true);
  });

  it('refuses a move from a player who is not on turn', async () => {
    await dealLiveRound(store, request(HOST, 0));
    const attempt = playLiveMove(store, {
      ...request(GUEST, currentVersion()),
      move: { type: 'show' },
    });
    expect(await errorCodeOf(() => attempt)).toBe('NOT_YOUR_TURN');
  });

  it('refuses a malformed move before touching the table', async () => {
    await dealLiveRound(store, request(HOST, 0));
    const attempt = playLiveMove(store, {
      ...request(HOST, currentVersion()),
      move: { type: 'pass' },
    });
    expect(await errorCodeOf(() => attempt)).toBe('INVALID_MOVE');
    expect(games.findOneAndReplace).toHaveBeenCalledTimes(1);
  });

  it('lets only the host deal or cancel', async () => {
    expect(await errorCodeOf(() => dealLiveRound(store, request(GUEST, 0)))).toBe('FORBIDDEN');
    await dealLiveRound(store, request(HOST, 0));
    expect(await errorCodeOf(() => cancelLiveRound(store, request(GUEST, currentVersion())))).toBe(
      'FORBIDDEN'
    );
  });
});

describe('coach cards', () => {
  it('advance in order, only for the card that is showing, and keep player cards private', async () => {
    await startLiveDemo(store, request(HOST, 0));
    const hostView = await pollLiveGame(store, { matchId: MATCH_ID, userId: HOST, knownVersion: null });
    expect(hostView.unchanged).toBe(false);
    if (hostView.unchanged) return;
    expect(hostView.game.demo.coach?.id).toBe('joker');

    expect(
      await errorCodeOf(() =>
        dismissCoachStep(store, { ...request(HOST, currentVersion()), stepId: 'your-turn' })
      )
    ).toBe('NO_COACH_STEP');

    const dismissed = await dismissCoachStep(store, {
      ...request(HOST, currentVersion()),
      stepId: 'joker',
    });
    expect(dismissed.demo.coach?.id).toBe('your-turn');

    const guestView = await pollLiveGame(store, {
      matchId: MATCH_ID,
      userId: GUEST,
      knownVersion: null,
    });
    expect(guestView.unchanged).toBe(false);
    if (guestView.unchanged) return;
    expect(guestView.game.demo.coach?.id).not.toBe('your-turn');
  });
});
