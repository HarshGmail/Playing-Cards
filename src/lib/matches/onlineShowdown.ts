import { MongoServerError, ObjectId } from 'mongodb';
import { canWatchMatch } from '@/lib/api/viewableMatch';
import { secureRandomBelow, secureShuffle } from '@/lib/cards/secureShuffle';
import { buildShoe, CARDS_PER_DECK } from '@/lib/cards/showdownCards';
import {
  getMatches,
  getOnlineShowdownGames,
  Match,
  OnlineShowdownGame,
} from '@/lib/db/collections';
import {
  applyPutDown,
  applyShow,
  cardsNeededFor,
  IllegalTableActionError,
  phaseOf,
  roundScoresFromReveal,
  startRound,
  viewForPlayer,
  type OnlineGameSnapshot,
  type OnlineShowdownView,
  type PutDownMove,
  type ShowdownTable,
} from '@/lib/domain/onlineShowdown';
import { deckCountOf, isOnlinePlay } from '@/lib/games/playMode';
import { logError } from '@/lib/logger';
import { completeRoundRecording, MatchServiceError, persistRoundScores } from './service';
import { saveRoundHistory } from './onlineShowdownHistory';
import { waitForTableChange } from './onlineTableWait';
import { watchTableChanges } from './onlineTableWatch';

export type OnlinePollResult =
  { unchanged: true; version: number } | { unchanged: false; game: OnlineShowdownView };

interface TableAction {
  matchId: string;
  userId: string;
  expectedVersion: number;
}

interface GameChanges {
  table: ShowdownTable | null;
  dealCount: number;
  roundRecorded: boolean;
}

const NO_GAME_VERSION = 0;
export const LONG_POLL_TIMEOUT_MS = 8_000;
const DUPLICATE_KEY_ERROR = 11000;
const CLIENT_ROUND_ID_PREFIX = 'online';

const NOT_FOUND = () => new MatchServiceError(404, 'NOT_FOUND', 'Not found');
const FORBIDDEN = () => new MatchServiceError(403, 'FORBIDDEN', 'Forbidden');
const STALE = () =>
  new MatchServiceError(
    409,
    'STALE_TABLE',
    'The table changed before your move landed. It has been refreshed.'
  );

function conflict(code: string, message: string): MatchServiceError {
  return new MatchServiceError(409, code, message);
}

async function loadMatch(matchId: string): Promise<Match> {
  if (!ObjectId.isValid(matchId)) throw NOT_FOUND();
  const matches = await getMatches();
  const match = await matches.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match) throw NOT_FOUND();
  return match;
}

async function loadGame(matchId: string): Promise<OnlineShowdownGame | null> {
  const games = await getOnlineShowdownGames();
  return games.findOne({ _id: matchId });
}

function snapshotOf(game: OnlineShowdownGame | null): OnlineGameSnapshot {
  return {
    version: game?.version ?? NO_GAME_VERSION,
    table: game?.table ?? null,
    roundRecorded: game?.roundRecorded ?? false,
  };
}

function versionOf(game: OnlineShowdownGame | null): number {
  return game?.version ?? NO_GAME_VERSION;
}

function seatedPlayerIds(match: Match): string[] {
  return match.roster
    .filter((entry) => entry.status === 'active')
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.userId);
}

function assertPlayable(match: Match) {
  if (!isOnlinePlay(match)) throw conflict('NOT_ONLINE', 'This match is not played online.');
  if (match.status !== 'active') throw conflict('MATCH_ENDED', 'This match has ended.');
}

function assertHost(match: Match, userId: string) {
  if (match.creatorId !== userId) throw FORBIDDEN();
}

function assertExpectedVersion(game: OnlineShowdownGame | null, expectedVersion: number) {
  if (versionOf(game) !== expectedVersion) throw STALE();
}

function assertRoundInPlay(
  game: OnlineShowdownGame | null
): asserts game is OnlineShowdownGame & { table: ShowdownTable } {
  if (!game || phaseOf(game.table) !== 'playing')
    throw conflict('NO_ROUND', 'No round is being played.');
}

function assertSeatsStillActive(match: Match, table: ShowdownTable) {
  const active = new Set(seatedPlayerIds(match));
  const unchanged =
    active.size === table.seats.length && table.seats.every((seat) => active.has(seat));
  if (!unchanged) {
    throw conflict(
      'ROSTER_CHANGED',
      'The roster changed during this round. The host should cancel and deal again.'
    );
  }
}

function runTableAction<T>(action: () => T): T {
  try {
    return action();
  } catch (err) {
    if (err instanceof IllegalTableActionError) throw conflict(err.code, err.message);
    throw err;
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  return err instanceof MongoServerError && err.code === DUPLICATE_KEY_ERROR;
}

async function replaceGame(
  matchId: string,
  expectedVersion: number,
  changes: GameChanges
): Promise<OnlineShowdownGame> {
  const games = await getOnlineShowdownGames();
  const replacement: OnlineShowdownGame = {
    _id: matchId,
    matchId,
    version: expectedVersion + 1,
    ...changes,
    updatedAt: new Date(),
  };
  try {
    const saved = await games.findOneAndReplace(
      { _id: matchId, version: expectedVersion },
      replacement,
      {
        upsert: expectedVersion === NO_GAME_VERSION,
        returnDocument: 'after',
      }
    );
    if (!saved) throw STALE();
    return saved;
  } catch (err) {
    if (isDuplicateKeyError(err)) throw STALE();
    throw err;
  }
}

function clientRoundIdFor(matchId: string, dealCount: number): string {
  return `${CLIENT_ROUND_ID_PREFIX}-${matchId}-${dealCount}`;
}

async function recordRevealedRound(
  matchId: string,
  match: Match,
  game: OnlineShowdownGame
): Promise<OnlineShowdownGame> {
  const table = game.table!;
  const reveal = table.reveal!;
  const persisted = await persistRoundScores({
    match,
    matchId,
    enteredBy: reveal.showerId,
    scores: roundScoresFromReveal(table.seats, reveal),
    clientRoundId: clientRoundIdFor(matchId, game.dealCount),
  });
  const saved = await replaceGame(matchId, game.version, {
    table,
    dealCount: game.dealCount,
    roundRecorded: true,
  });
  await completeRoundRecording(persisted).catch((err) => logError('online-round', err));
  return saved;
}

async function assertCanWatch(match: Match, userId: string) {
  if (!(await canWatchMatch(match, userId))) throw FORBIDDEN();
}

async function readStoredVersion(matchId: string): Promise<number> {
  const games = await getOnlineShowdownGames();
  return versionOf(await games.findOne({ _id: matchId }, { projection: { version: 1 } }));
}

async function longPollOnlineGame(
  matchId: string,
  userId: string,
  knownVersion: number
): Promise<OnlinePollResult> {
  await assertCanWatch(await loadMatch(matchId), userId);
  const outcome = await waitForTableChange({
    knownVersion,
    readVersion: () => readStoredVersion(matchId),
    subscribe: (handlers) => watchTableChanges(matchId, handlers),
    timeoutMs: LONG_POLL_TIMEOUT_MS,
  });
  if (outcome === 'timeout') return { unchanged: true, version: knownVersion };
  return { unchanged: false, game: viewForPlayer(snapshotOf(await loadGame(matchId)), userId) };
}

export async function pollOnlineGame({
  matchId,
  userId,
  knownVersion,
  wait = false,
}: {
  matchId: string;
  userId: string;
  knownVersion: number | null;
  wait?: boolean;
}): Promise<OnlinePollResult> {
  if (!ObjectId.isValid(matchId)) throw NOT_FOUND();
  if (knownVersion !== null && wait) return longPollOnlineGame(matchId, userId, knownVersion);
  const games = await getOnlineShowdownGames();
  if (knownVersion !== null) {
    const changed = await games.findOne({ _id: matchId, version: { $ne: knownVersion } });
    if (!changed) return { unchanged: true, version: knownVersion };
    await assertCanWatch(await loadMatch(matchId), userId);
    return { unchanged: false, game: viewForPlayer(snapshotOf(changed), userId) };
  }
  await assertCanWatch(await loadMatch(matchId), userId);
  return { unchanged: false, game: viewForPlayer(snapshotOf(await loadGame(matchId)), userId) };
}

export async function dealOnlineRound({
  matchId,
  userId,
  expectedVersion,
}: TableAction): Promise<OnlineShowdownView> {
  let match = await loadMatch(matchId);
  assertHost(match, userId);
  assertPlayable(match);
  let game = await loadGame(matchId);
  assertExpectedVersion(game, expectedVersion);
  if (phaseOf(game?.table ?? null) === 'playing') {
    throw conflict('ROUND_IN_PROGRESS', 'Finish or cancel the current round first.');
  }
  if (game?.table?.reveal && !game.roundRecorded) {
    game = await recordRevealedRound(matchId, match, game);
    match = await loadMatch(matchId);
  }

  const seats = seatedPlayerIds(match);
  if (seats.length < 2) {
    throw conflict('NOT_ENOUGH_PLAYERS', 'A round needs at least two active players.');
  }
  const decks = deckCountOf(match);
  if (cardsNeededFor(seats.length) > decks * CARDS_PER_DECK) {
    throw conflict(
      'NOT_ENOUGH_CARDS',
      'Not enough cards for this many players. Add a deck in match settings.'
    );
  }

  const dealCount = (game?.dealCount ?? 0) + 1;
  const table = startRound({
    round: match.roundsPlayed + 1,
    dealNumber: dealCount,
    decks,
    seats,
    shuffledDeck: secureShuffle(buildShoe(decks)),
  });
  const saved = await replaceGame(matchId, versionOf(game), {
    table,
    dealCount,
    roundRecorded: false,
  });
  return viewForPlayer(snapshotOf(saved), userId);
}

export async function playOnlineTurn({
  matchId,
  userId,
  expectedVersion,
  move,
}: TableAction & { move: PutDownMove }): Promise<OnlineShowdownView> {
  const match = await loadMatch(matchId);
  assertPlayable(match);
  const game = await loadGame(matchId);
  assertExpectedVersion(game, expectedVersion);
  assertRoundInPlay(game);
  const table = runTableAction(() => applyPutDown(game.table, userId, move, secureRandomBelow));
  const saved = await replaceGame(matchId, game.version, {
    table,
    dealCount: game.dealCount,
    roundRecorded: false,
  });
  return viewForPlayer(snapshotOf(saved), userId);
}

export async function showOnline({
  matchId,
  userId,
  expectedVersion,
}: TableAction): Promise<OnlineShowdownView> {
  const match = await loadMatch(matchId);
  assertPlayable(match);
  const game = await loadGame(matchId);
  assertExpectedVersion(game, expectedVersion);
  assertRoundInPlay(game);
  assertSeatsStillActive(match, game.table);
  const table = runTableAction(() => applyShow(game.table, userId));
  const revealed = await replaceGame(matchId, game.version, {
    table,
    dealCount: game.dealCount,
    roundRecorded: false,
  });
  await saveRoundHistory({
    matchId,
    dealNumber: table.dealNumber,
    table,
    outcome: 'show',
    now: new Date(),
  }).catch((err) => logError('online-round-history', err));
  const recorded = await recordRevealedRound(matchId, match, revealed).catch((err) => {
    logError('online-show', err);
    return revealed;
  });
  return viewForPlayer(snapshotOf(recorded), userId);
}

export async function cancelOnlineRound({
  matchId,
  userId,
  expectedVersion,
}: TableAction): Promise<OnlineShowdownView> {
  const match = await loadMatch(matchId);
  assertHost(match, userId);
  const game = await loadGame(matchId);
  assertExpectedVersion(game, expectedVersion);
  assertRoundInPlay(game);
  const saved = await replaceGame(matchId, game.version, {
    table: null,
    dealCount: game.dealCount,
    roundRecorded: false,
  });
  await saveRoundHistory({
    matchId,
    dealNumber: game.table.dealNumber,
    table: game.table,
    outcome: 'cancelled',
    now: new Date(),
  }).catch((err) => logError('online-round-history', err));
  return viewForPlayer(snapshotOf(saved), userId);
}
