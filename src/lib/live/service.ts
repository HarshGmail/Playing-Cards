import { MongoServerError, ObjectId, type Collection } from 'mongodb';
import { canWatchMatch } from '@/lib/api/viewableMatch';
import { secureRandomBelow } from '@/lib/cards/secureShuffle';
import { isDesignatedSpectator, isMatchParticipant, spectatorsSeeHandsOf } from '@/lib/domain/matchAccess';
import { getMatches, type LiveGameDoc, type Match } from '@/lib/db/collections';
import { deckCountOf, isOnlinePlay, liveGameKeyFor } from '@/lib/games/playMode';
import { logError } from '@/lib/logger';
import { completeRoundRecording, MatchServiceError, persistRoundScores } from '@/lib/matches/service';
import {
  IllegalLiveActionError,
  type AnyLiveGameEngine,
  type LiveCoachTrigger,
  type LiveGameView,
  type LivePhase,
} from './engine';
import {
  activeCoachStep,
  coachCardFor,
  dismissedDemoState,
  demoStateOf,
  isDemoOffered,
  NO_DEMO_STATE,
  resetDemoState,
  roundNeedsRecording,
  startedDemoState,
  type LiveDemoState,
} from './demo';
import { tableViewFor, type LiveViewer } from './spectatorView';

export interface LiveRoundEnded {
  matchId: string;
  table: unknown;
  outcome: 'ended' | 'cancelled';
  now: Date;
}

export type LiveGamesCollection = () => Promise<Collection<LiveGameDoc>>;

export interface LiveGameStore {
  engine: AnyLiveGameEngine;
  collection: LiveGamesCollection;
  onRoundEnded?: (round: LiveRoundEnded) => Promise<void>;
}

export interface LiveRequest {
  matchId: string;
  userId: string;
  expectedVersion: number;
}

export interface LivePollInput {
  matchId: string;
  userId: string;
  knownVersion: number | null;
}

export type LivePollResult =
  | { unchanged: true; version: number }
  | { unchanged: false; game: LiveGameView<unknown> };

interface LiveGameChanges {
  table: unknown;
  dealCount: number;
  roundRecorded: boolean;
  demo: LiveDemoState;
}

const NO_GAME_VERSION = 0;
const SINGLE_DECK = 1;
const MIN_PLAYERS = 2;
const DUPLICATE_KEY_ERROR = 11000;
const CLIENT_ROUND_ID_PREFIX = 'online';
const ROUND_HISTORY_LOG_LABEL = 'online-round-history';
const ROUND_RECORD_LOG_LABEL = 'online-round';
const ROUND_END_LOG_LABEL = 'online-show';
const DEMO_UNAVAILABLE_MESSAGE = 'The demo round is only offered before the first deal.';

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

export async function loadDoc(store: LiveGameStore, matchId: string): Promise<LiveGameDoc | null> {
  const games = await store.collection();
  return games.findOne({ _id: matchId });
}

function versionOf(doc: LiveGameDoc | null): number {
  return doc?.version ?? NO_GAME_VERSION;
}

function hasTable(table: unknown): boolean {
  return table !== null && table !== undefined;
}

function phaseOf(engine: AnyLiveGameEngine, table: unknown): LivePhase {
  if (!hasTable(table)) return 'idle';
  return engine.isRoundOver(table) ? 'revealed' : 'playing';
}

function coachTriggersFor(engine: AnyLiveGameEngine, table: unknown): LiveCoachTrigger[] {
  return hasTable(table) && engine.activeCoachTriggers ? engine.activeCoachTriggers(table) : [];
}

function isDemoOfferedFor(store: LiveGameStore, doc: LiveGameDoc | null): boolean {
  return isDemoOffered({
    hasScenario: store.engine.demoScenario !== undefined,
    hasTable: hasTable(doc?.table),
    dealCount: doc?.dealCount ?? 0,
    demo: demoStateOf(doc),
  });
}

function seatedPlayerIds(match: Match): string[] {
  return match.roster
    .filter((entry) => entry.status === 'active')
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.userId);
}

function decksFor(engine: AnyLiveGameEngine, match: Match): number {
  return engine.options.includes('deckCount') ? deckCountOf(match) : SINGLE_DECK;
}

function assertPlayable(store: LiveGameStore, match: Match) {
  if (!isOnlinePlay(match) || liveGameKeyFor(match.gameType, match.gameLabel) !== store.engine.key) {
    throw conflict('NOT_ONLINE', 'This match is not played online.');
  }
  if (match.status !== 'active') throw conflict('MATCH_ENDED', 'This match has ended.');
}

function assertHost(match: Match, userId: string) {
  if (match.creatorId !== userId) throw FORBIDDEN();
}

function assertCanAct(match: Match, userId: string) {
  if (isDesignatedSpectator(match, userId)) throw FORBIDDEN();
}

function viewerFor(match: Match, userId: string): LiveViewer {
  return {
    userId,
    isDesignatedSpectator: isDesignatedSpectator(match, userId),
    spectatorsSeeHands: spectatorsSeeHandsOf(match),
  };
}

export async function bumpLiveGameVersion(store: LiveGameStore, matchId: string): Promise<void> {
  const games = await store.collection();
  await games.updateOne(
    { _id: matchId },
    {
      $inc: { version: 1 },
      $set: { updatedAt: new Date() },
      $setOnInsert: {
        matchId,
        gameKey: store.engine.key,
        dealCount: 0,
        table: null,
        roundRecorded: false,
      },
    },
    { upsert: true }
  );
}

function assertExpectedVersion(doc: LiveGameDoc | null, expectedVersion: number) {
  if (versionOf(doc) !== expectedVersion) throw STALE();
}

function requirePlayingRound(store: LiveGameStore, doc: LiveGameDoc | null): LiveGameDoc {
  if (!doc || phaseOf(store.engine, doc.table) !== 'playing') {
    throw conflict('NO_ROUND', 'No round is being played.');
  }
  return doc;
}

function assertRosterMatches(match: Match, roundPlayerIds: string[]) {
  const active = new Set(seatedPlayerIds(match));
  const unchanged =
    active.size === roundPlayerIds.length && roundPlayerIds.every((playerId) => active.has(playerId));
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
    if (err instanceof IllegalLiveActionError) throw conflict(err.code, err.message);
    throw err;
  }
}

function parseMove(engine: AnyLiveGameEngine, move: unknown): unknown {
  const parsed = engine.actionSchema.safeParse(move);
  if (!parsed.success) {
    throw new MatchServiceError(400, 'INVALID_MOVE', parsed.error.issues[0]?.message ?? 'Invalid move');
  }
  return parsed.data;
}

function isDuplicateKeyError(err: unknown): boolean {
  return err instanceof MongoServerError && err.code === DUPLICATE_KEY_ERROR;
}

async function replaceDoc(
  store: LiveGameStore,
  matchId: string,
  expectedVersion: number,
  changes: LiveGameChanges
): Promise<LiveGameDoc> {
  const games: Collection<LiveGameDoc> = await store.collection();
  const replacement: LiveGameDoc = {
    _id: matchId,
    matchId,
    gameKey: store.engine.key,
    version: expectedVersion + 1,
    ...changes,
    updatedAt: new Date(),
  };
  try {
    const saved = await games.findOneAndReplace(
      { _id: matchId, version: expectedVersion },
      replacement,
      { upsert: expectedVersion === NO_GAME_VERSION, returnDocument: 'after' }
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

function viewOf(store: LiveGameStore, doc: LiveGameDoc | null, viewer: LiveViewer): LiveGameView<unknown> {
  const table = doc?.table ?? null;
  const demo = demoStateOf(doc);
  return {
    version: versionOf(doc),
    phase: phaseOf(store.engine, table),
    roundRecorded: doc?.roundRecorded ?? false,
    spectatorsSeeHands: viewer.spectatorsSeeHands,
    table: hasTable(table) ? tableViewFor(store.engine, table, viewer) : null,
    demo: {
      offered: isDemoOfferedFor(store, doc),
      round: demo.round,
      coach: coachCardFor(demo, coachTriggersFor(store.engine, table), viewer.userId),
    },
  };
}

async function assertCanWatch(match: Match, userId: string) {
  if (!(await canWatchMatch(match, userId))) throw FORBIDDEN();
}

async function watcherViewOf(
  store: LiveGameStore,
  matchId: string,
  userId: string,
  doc: LiveGameDoc | null
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  await assertCanWatch(match, userId);
  return viewOf(store, doc, viewerFor(match, userId));
}

export async function pollLiveGame(
  store: LiveGameStore,
  { matchId, userId, knownVersion }: LivePollInput
): Promise<LivePollResult> {
  if (!ObjectId.isValid(matchId)) throw NOT_FOUND();
  const games = await store.collection();
  if (knownVersion !== null) {
    const changed = await games.findOne({ _id: matchId, version: { $ne: knownVersion } });
    if (!changed) return { unchanged: true, version: knownVersion };
    return { unchanged: false, game: await watcherViewOf(store, matchId, userId, changed) };
  }
  return { unchanged: false, game: await watcherViewOf(store, matchId, userId, await loadDoc(store, matchId)) };
}

export async function readLiveGame(
  store: LiveGameStore,
  { matchId, userId }: { matchId: string; userId: string }
): Promise<LiveGameView<unknown>> {
  if (!ObjectId.isValid(matchId)) throw NOT_FOUND();
  return watcherViewOf(store, matchId, userId, await loadDoc(store, matchId));
}

async function notifyRoundEnded(
  store: LiveGameStore,
  matchId: string,
  table: unknown,
  outcome: LiveRoundEnded['outcome']
) {
  if (!store.onRoundEnded) return;
  await store
    .onRoundEnded({ matchId, table, outcome, now: new Date() })
    .catch((err) => logError(ROUND_HISTORY_LOG_LABEL, err));
}

async function recordRevealedRound(
  store: LiveGameStore,
  matchId: string,
  match: Match,
  doc: LiveGameDoc
): Promise<LiveGameDoc> {
  const result = store.engine.roundScores(doc.table);
  if (!result) throw conflict('NO_ROUND', 'No finished round to record.');
  const persisted = await persistRoundScores({
    match,
    matchId,
    enteredBy: result.enteredBy,
    scores: result.entries,
    clientRoundId: clientRoundIdFor(matchId, doc.dealCount),
  });
  const saved = await replaceDoc(store, matchId, doc.version, {
    table: doc.table,
    dealCount: doc.dealCount,
    roundRecorded: true,
    demo: demoStateOf(doc),
  });
  await completeRoundRecording(persisted).catch((err) => logError(ROUND_RECORD_LOG_LABEL, err));
  return saved;
}

function awaitsRecording(store: LiveGameStore, doc: LiveGameDoc): boolean {
  return (
    hasTable(doc.table) &&
    roundNeedsRecording(store.engine.isRoundOver(doc.table), doc.roundRecorded, demoStateOf(doc))
  );
}

export async function dealLiveRound(
  store: LiveGameStore,
  { matchId, userId, expectedVersion }: LiveRequest
): Promise<LiveGameView<unknown>> {
  let match = await loadMatch(matchId);
  assertHost(match, userId);
  assertPlayable(store, match);
  let doc = await loadDoc(store, matchId);
  assertExpectedVersion(doc, expectedVersion);
  if (phaseOf(store.engine, doc?.table ?? null) === 'playing') {
    throw conflict('ROUND_IN_PROGRESS', 'Finish or cancel the current round first.');
  }
  if (doc && awaitsRecording(store, doc)) {
    doc = await recordRevealedRound(store, matchId, match, doc);
    match = await loadMatch(matchId);
  }

  const seats = seatedPlayerIds(match);
  if (seats.length < MIN_PLAYERS) {
    throw conflict('NOT_ENOUGH_PLAYERS', 'A round needs at least two active players.');
  }
  const dealNumber = (doc?.dealCount ?? 0) + 1;
  const table = runTableAction(() =>
    store.engine.startRound({
      round: match.roundsPlayed + 1,
      dealNumber,
      decks: decksFor(store.engine, match),
      seats,
      randomBelow: secureRandomBelow,
    })
  );
  const saved = await replaceDoc(store, matchId, versionOf(doc), {
    table,
    dealCount: dealNumber,
    roundRecorded: false,
    demo: resetDemoState(demoStateOf(doc)),
  });
  return viewOf(store, saved, viewerFor(match, userId));
}

export async function playLiveMove(
  store: LiveGameStore,
  { matchId, userId, expectedVersion, move }: LiveRequest & { move: unknown }
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  assertCanAct(match, userId);
  assertPlayable(store, match);
  const loaded = await loadDoc(store, matchId);
  assertExpectedVersion(loaded, expectedVersion);
  const current = requirePlayingRound(store, loaded);
  const action = parseMove(store.engine, move);
  const table = runTableAction(() =>
    store.engine.applyAction(current.table, userId, action, secureRandomBelow)
  );
  const result = store.engine.roundScores(table);
  if (result) assertRosterMatches(match, result.entries.map((entry) => entry.playerId));
  const saved = await replaceDoc(store, matchId, current.version, {
    table,
    dealCount: current.dealCount,
    roundRecorded: false,
    demo: demoStateOf(current),
  });
  if (!result || demoStateOf(current).round) return viewOf(store, saved, viewerFor(match, userId));
  await notifyRoundEnded(store, matchId, table, 'ended');
  const recorded = await recordRevealedRound(store, matchId, match, saved).catch((err) => {
    logError(ROUND_END_LOG_LABEL, err);
    return saved;
  });
  return viewOf(store, recorded, viewerFor(match, userId));
}

export async function annotateRevealedRound(
  store: LiveGameStore,
  { matchId, userId }: { matchId: string; userId: string },
  annotate: (table: unknown) => unknown
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  const viewer = viewerFor(match, userId);
  const doc = await loadDoc(store, matchId);
  if (!doc || !hasTable(doc.table)) return viewOf(store, doc, viewer);
  const annotated = annotate(doc.table);
  if (annotated === doc.table) return viewOf(store, doc, viewer);
  const saved = await replaceDoc(store, matchId, doc.version, {
    table: annotated,
    dealCount: doc.dealCount,
    roundRecorded: doc.roundRecorded,
    demo: demoStateOf(doc),
  });
  return viewOf(store, saved, viewer);
}

export async function cancelLiveRound(
  store: LiveGameStore,
  { matchId, userId, expectedVersion }: LiveRequest
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  assertHost(match, userId);
  const loaded = await loadDoc(store, matchId);
  assertExpectedVersion(loaded, expectedVersion);
  const current = requirePlayingRound(store, loaded);
  const saved = await replaceDoc(store, matchId, current.version, {
    table: null,
    dealCount: current.dealCount,
    roundRecorded: false,
    demo: resetDemoState(demoStateOf(current)),
  });
  if (!demoStateOf(current).round) await notifyRoundEnded(store, matchId, current.table, 'cancelled');
  return viewOf(store, saved, viewerFor(match, userId));
}

export async function startLiveDemo(
  store: LiveGameStore,
  { matchId, userId, expectedVersion }: LiveRequest
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  assertHost(match, userId);
  assertPlayable(store, match);
  const doc = await loadDoc(store, matchId);
  assertExpectedVersion(doc, expectedVersion);
  if (!isDemoOfferedFor(store, doc) || match.roundsPlayed > 0) {
    throw conflict('DEMO_UNAVAILABLE', DEMO_UNAVAILABLE_MESSAGE);
  }
  const seats = seatedPlayerIds(match);
  if (seats.length < MIN_PLAYERS) {
    throw conflict('NOT_ENOUGH_PLAYERS', 'A round needs at least two active players.');
  }
  const scenario = store.engine.demoScenario?.(seats);
  if (!scenario) throw conflict('DEMO_UNAVAILABLE', 'There is no demo round for this many players.');
  const dealNumber = (doc?.dealCount ?? 0) + 1;
  const table = runTableAction(() =>
    store.engine.startRound({
      round: match.roundsPlayed + 1,
      dealNumber,
      decks: scenario.decks,
      seats,
      randomBelow: secureRandomBelow,
      deckOrder: scenario.deckOrder,
    })
  );
  const saved = await replaceDoc(store, matchId, versionOf(doc), {
    table,
    dealCount: dealNumber,
    roundRecorded: false,
    demo: startedDemoState(demoStateOf(doc), scenario.coachSteps),
  });
  return viewOf(store, saved, viewerFor(match, userId));
}

export async function skipLiveDemo(
  store: LiveGameStore,
  { matchId, userId, expectedVersion }: LiveRequest
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  assertHost(match, userId);
  assertPlayable(store, match);
  const doc = await loadDoc(store, matchId);
  assertExpectedVersion(doc, expectedVersion);
  if (!isDemoOfferedFor(store, doc)) throw conflict('DEMO_UNAVAILABLE', DEMO_UNAVAILABLE_MESSAGE);
  const saved = await replaceDoc(store, matchId, versionOf(doc), {
    table: null,
    dealCount: doc?.dealCount ?? 0,
    roundRecorded: false,
    demo: { ...NO_DEMO_STATE, skipped: true },
  });
  return viewOf(store, saved, viewerFor(match, userId));
}

export async function endLiveDemo(
  store: LiveGameStore,
  { matchId, userId, expectedVersion }: LiveRequest
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  assertHost(match, userId);
  const doc = await loadDoc(store, matchId);
  assertExpectedVersion(doc, expectedVersion);
  if (!doc || !hasTable(doc.table) || !demoStateOf(doc).round) {
    throw conflict('NO_DEMO', 'No demo round is running.');
  }
  const saved = await replaceDoc(store, matchId, doc.version, {
    table: null,
    dealCount: doc.dealCount,
    roundRecorded: false,
    demo: resetDemoState(demoStateOf(doc)),
  });
  return viewOf(store, saved, viewerFor(match, userId));
}

export async function dismissCoachStep(
  store: LiveGameStore,
  { matchId, userId, expectedVersion, stepId }: LiveRequest & { stepId: string }
): Promise<LiveGameView<unknown>> {
  const match = await loadMatch(matchId);
  if (!isMatchParticipant(match, userId)) throw FORBIDDEN();
  const doc = await loadDoc(store, matchId);
  assertExpectedVersion(doc, expectedVersion);
  const demo = demoStateOf(doc);
  if (!doc || !hasTable(doc.table) || !demo.round) {
    throw conflict('NO_COACH', 'No demo coach card is showing.');
  }
  const step = activeCoachStep(demo, coachTriggersFor(store.engine, doc.table), userId);
  if (step?.id !== stepId) throw conflict('NO_COACH_STEP', 'That coach card is no longer showing.');
  const saved = await replaceDoc(store, matchId, doc.version, {
    table: doc.table,
    dealCount: doc.dealCount,
    roundRecorded: doc.roundRecorded,
    demo: dismissedDemoState(demo, stepId),
  });
  return viewOf(store, saved, viewerFor(match, userId));
}
