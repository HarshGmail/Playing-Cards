import { ObjectId } from 'mongodb';
import {
  getFriendships,
  getMatches,
  getScores,
  getUsers,
  Match,
  RosterEntry,
} from '@/lib/db/collections';
import { withTransaction } from '@/lib/db/client';
import { logError } from '@/lib/logger';
import {
  CreateMatchInput,
  UpdateMatchSettingsInput,
  updateMatchSettingsSchema,
  UpdateRoundInput,
} from '@/lib/schemas/match';
import { toGameType } from '@/lib/games/catalog';
import { invitePlayersToMatch } from '@/lib/domain/matchInvites';
import { buildRosterEntry } from '@/lib/domain/rosterEntry';
import { computeMatchLeaderboard, LeaderboardEntry } from '@/lib/domain/ranking';
import { notifyUsers } from '@/lib/notifications/create';
import { notifyRoundScored } from '@/lib/notifications/roundScored';
import { onMatchDeleted, onMatchEnded, onRoundsChanged } from '@/lib/events/matchEvents';
import { computeWinForecast, WinForecast } from '@/lib/stats/winProbability';

export class MatchServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'MatchServiceError';
  }
}

export interface MatchPlayer {
  userId: string;
  username: string;
  name: string;
}

export interface RoundScore {
  playerId: string;
  value: number;
  wrongShow?: boolean;
}

export interface CreatedMatch {
  id: string;
  name: string;
  creatorId: string;
  status: Match['status'];
  invitedCount: number;
  addedDirectlyCount: number;
}

export interface SubmittedRound {
  matchId: string;
  round: number;
  scoreCount: number;
  version: number;
}

export interface StandingRow {
  position: number;
  player: MatchPlayer;
  total: number;
  gamesWon: number;
  roundsPlayed: number;
  isDnf: boolean;
}

export interface MatchStandingsView {
  id: string;
  name: string;
  status: Match['status'];
  roundsPlayed: number;
  targetRounds: number | null;
  standings: StandingRow[];
  winForecast: WinForecast | null;
}

export interface MatchListItem {
  id: string;
  name: string;
  status: Match['status'];
  roundsPlayed: number;
  createdAt: Date;
  endedAt: Date | null;
  players: string[];
}

const NOT_FOUND = () => new MatchServiceError(404, 'NOT_FOUND', 'Not found');
const FORBIDDEN = () => new MatchServiceError(403, 'FORBIDDEN', 'Forbidden');

const PLAYER_PROJECTION = { username: 1, name: 1 } as const;

function toMatchPlayer(user: { _id?: { toString(): string }; username: string; name: string }): MatchPlayer {
  return { userId: user._id!.toString(), username: user.username, name: user.name };
}

function validObjectIds(ids: string[]): ObjectId[] {
  return ids.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
}

async function findMatchDocument(matchId: string) {
  if (!ObjectId.isValid(matchId)) throw NOT_FOUND();
  const matches = await getMatches();
  const match = await matches.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match) throw NOT_FOUND();
  return match;
}

export async function loadPlayers(userIds: string[]): Promise<Map<string, MatchPlayer>> {
  const ids = validObjectIds(userIds);
  if (ids.length === 0) return new Map();
  const users = await getUsers();
  const docs = await users
    .find({ _id: { $in: ids } }, { projection: PLAYER_PROJECTION })
    .toArray();
  return new Map(docs.map((doc) => [doc._id!.toString(), toMatchPlayer(doc)]));
}

function activeRosterEntries(roster: RosterEntry[]): RosterEntry[] {
  return roster.filter((entry) => entry.status === 'active');
}

export async function findUsersByUsername(usernames: string[]): Promise<MatchPlayer[]> {
  if (usernames.length === 0) return [];
  const users = await getUsers();
  const docs = await users
    .find({ username: { $in: usernames } }, { projection: PLAYER_PROJECTION })
    .toArray();
  return docs.map(toMatchPlayer);
}

export async function listFriends(userId: string): Promise<MatchPlayer[]> {
  const friendships = await getFriendships();
  const links = await friendships.find({ $or: [{ userA: userId }, { userB: userId }] }).toArray();
  const friendIds = links.map((link) => (link.userA === userId ? link.userB : link.userA));
  const users = await getUsers();
  const docs = await users
    .find({ _id: { $in: validObjectIds(friendIds) } }, { projection: PLAYER_PROJECTION })
    .toArray();
  return docs.map(toMatchPlayer);
}

export interface CreateMatchOptions {
  canAddDirectly?: boolean;
}

export async function createMatch(
  userId: string,
  input: CreateMatchInput,
  { canAddDirectly = false }: CreateMatchOptions = {}
): Promise<CreatedMatch> {
  if (input.addDirectly && !canAddDirectly) throw FORBIDDEN();

  const matchesCol = await getMatches();
  const usersCol = await getUsers();

  const invitedIds = Array.from(new Set(input.players)).filter((id) => id !== userId);
  const playerIds = [userId, ...invitedIds];

  if (playerIds.some((id) => !ObjectId.isValid(id))) {
    throw new MatchServiceError(400, 'INVALID_PLAYERS', 'Some players not found');
  }

  const players = await usersCol
    .find({ _id: { $in: playerIds.map((id) => new ObjectId(id)) } })
    .toArray();

  if (players.length !== playerIds.length) {
    throw new MatchServiceError(400, 'INVALID_PLAYERS', 'Some players not found');
  }

  if (invitedIds.length === 0) {
    throw new MatchServiceError(400, 'INVALID_PLAYERS', 'Invite at least one other player');
  }

  const creator = players.find((p) => p._id?.toString() === userId);

  const roster: RosterEntry[] = [
    {
      userId,
      userName: creator?.name || '',
      joinedAtRound: 1,
      status: 'active' as const,
      dnfAfterRound: null,
      order: 0,
    },
  ];

  const directlyAddedPlayers = input.addDirectly
    ? invitedIds.map((id) => players.find((p) => p._id?.toString() === id)!)
    : [];

  directlyAddedPlayers.forEach((player) => {
    roster.push(
      buildRosterEntry(
        { roster, roundsPlayed: 0 },
        { userId: player._id!.toString(), userName: player.name }
      )
    );
  });

  const spectatorIds = input.spectatorIds.filter((id) => !playerIds.includes(id));
  const spectatorUsers = spectatorIds.length
    ? await usersCol.find({ _id: { $in: spectatorIds.map((id) => new ObjectId(id)) } }).toArray()
    : [];

  if (spectatorUsers.length !== spectatorIds.length) {
    throw new MatchServiceError(400, 'INVALID_SPECTATORS', 'Some spectators not found');
  }

  const spectators = spectatorIds.map((spectatorId) => {
    const spectator = spectatorUsers.find((s) => s._id?.toString() === spectatorId);
    return { userId: spectatorId, userName: spectator?.name || '' };
  });

  const matchDoc: Match = {
    name: input.name,
    nameLower: input.name.toLowerCase(),
    creatorId: userId,
    creatorRole: input.creatorRole,
    rankPreference: input.rankPreference,
    gameType: input.gameType,
    gameLabel: input.gameLabel,
    targetRounds: input.targetRounds,
    ...(input.playMode === 'online' ? { playMode: input.playMode, deckCount: input.deckCount } : {}),
    spectatorsSeeHands: false,
    status: 'active',
    deletedAt: null,
    tiebreakers: input.tiebreakers,
    roster,
    spectators,
    roundsPlayed: 0,
    version: 1,
    createdAt: new Date(),
    endedAt: null,
  };

  const result = await matchesCol.insertOne(matchDoc);
  const matchId = result.insertedId.toString();

  const invited = input.addDirectly
    ? []
    : await invitePlayersToMatch({
        matchId,
        matchName: matchDoc.name,
        invitedBy: userId,
        invitedByName: creator?.name || '',
        userIds: invitedIds,
      });

  await notifyUsers(
    directlyAddedPlayers.map((player) => player._id!.toString()),
    'added-to-match',
    {
      matchId,
      matchName: matchDoc.name,
      role: 'player',
      invitedByName: creator?.name || '',
    }
  ).catch((err) => logError('create-match', err));

  await notifyUsers(spectatorIds, 'added-to-match', {
    matchId,
    matchName: matchDoc.name,
    role: 'spectator',
    invitedByName: creator?.name || '',
  }).catch((err) => logError('create-match', err));

  return {
    id: matchId,
    name: matchDoc.name,
    creatorId: matchDoc.creatorId,
    status: matchDoc.status,
    invitedCount: invited.length,
    addedDirectlyCount: directlyAddedPlayers.length,
  };
}

export async function getActiveRoster(matchId: string, userId: string): Promise<MatchPlayer[]> {
  const match = await findMatchDocument(matchId);
  if (match.creatorId !== userId) throw FORBIDDEN();
  const active = activeRosterEntries(match.roster);
  const players = await loadPlayers(active.map((entry) => entry.userId));
  return active.map(
    (entry) => players.get(entry.userId) ?? { userId: entry.userId, username: '', name: entry.userName }
  );
}

export async function submitRound({
  matchId,
  userId,
  scores,
  clientRoundId,
}: {
  matchId: string;
  userId: string;
  scores: RoundScore[];
  clientRoundId?: string;
}): Promise<SubmittedRound> {
  const match = await findMatchDocument(matchId);
  if (match.creatorId !== userId) throw FORBIDDEN();
  return recordRoundForMatch({ match, matchId, enteredBy: userId, scores, clientRoundId });
}

export async function recordRound({
  matchId,
  enteredBy,
  scores,
  clientRoundId,
}: {
  matchId: string;
  enteredBy: string;
  scores: RoundScore[];
  clientRoundId?: string;
}): Promise<SubmittedRound> {
  const match = await findMatchDocument(matchId);
  return recordRoundForMatch({ match, matchId, enteredBy, scores, clientRoundId });
}

interface RoundPersistenceInput {
  match: Match;
  matchId: string;
  enteredBy: string;
  scores: RoundScore[];
  clientRoundId?: string;
}

export interface PersistedRound {
  submitted: SubmittedRound;
  match: Match;
  scores: RoundScore[];
  enteredBy: string;
  isNewRound: boolean;
}

async function recordRoundForMatch(input: RoundPersistenceInput): Promise<SubmittedRound> {
  const persisted = await persistRoundScores(input);
  await completeRoundRecording(persisted);
  return persisted.submitted;
}

export async function persistRoundScores({
  match,
  matchId,
  enteredBy,
  scores,
  clientRoundId,
}: RoundPersistenceInput): Promise<PersistedRound> {
  if (clientRoundId) {
    const alreadyRecorded = await (await getScores()).findOne(
      { matchId, clientRoundId },
      { projection: { round: 1 } }
    );
    if (alreadyRecorded) {
      return {
        submitted: {
          matchId,
          round: alreadyRecorded.round,
          scoreCount: scores.length,
          version: match.version,
        },
        match,
        scores,
        enteredBy,
        isNewRound: false,
      };
    }
  }

  const activePlayerIds = activeRosterEntries(match.roster).map((entry) => entry.userId);

  if (activePlayerIds.length < 2) {
    throw new MatchServiceError(
      409,
      'NOT_ENOUGH_PLAYERS',
      'A round needs at least two active players — wait for your invites to be accepted.'
    );
  }

  const submittedPlayerIds = new Set(scores.map((score) => score.playerId));

  if (activePlayerIds.some((playerId) => !submittedPlayerIds.has(playerId))) {
    throw new MatchServiceError(400, 'INCOMPLETE_SCORES', 'Missing scores for active players');
  }

  if (Array.from(submittedPlayerIds).some((playerId) => !activePlayerIds.includes(playerId))) {
    throw new MatchServiceError(400, 'INVALID_PLAYERS', 'Scores for non-active players');
  }

  const nextRound = match.roundsPlayed + 1;
  const matchesCol = await getMatches();
  const scoresCol = await getScores();

  const scoreDocuments = scores.map((score) => ({
    matchId,
    round: nextRound,
    playerId: score.playerId,
    value: score.value,
    enteredBy,
    enteredAt: new Date(),
    editHistory: [],
    ...(score.wrongShow ? { wrongShow: true } : {}),
    ...(clientRoundId ? { clientRoundId } : {}),
  }));

  await withTransaction(async (session) => {
    await scoresCol.insertMany(scoreDocuments, { session });
    await matchesCol.updateOne(
      { _id: new ObjectId(matchId) },
      {
        $set: { roundsPlayed: nextRound },
        $inc: { version: 1 },
      },
      { session }
    );
  });

  return {
    submitted: {
      matchId,
      round: nextRound,
      scoreCount: scoreDocuments.length,
      version: match.version + 1,
    },
    match,
    scores,
    enteredBy,
    isNewRound: true,
  };
}

export async function completeRoundRecording(persisted: PersistedRound): Promise<void> {
  if (!persisted.isNewRound) return;
  const { submitted, match, scores, enteredBy } = persisted;

  await notifyRoundScored({
    match,
    round: submitted.round,
    scores,
    scoredBy: enteredBy,
    edited: false,
  }).catch((err) => logError('submit-round', err));

  await onRoundsChanged(submitted.matchId).catch((err) => logError('submit-round', err));
}

export async function endMatch({
  matchId,
  userId,
}: {
  matchId: string;
  userId: string;
}): Promise<{ matchId: string; status: 'ended'; endedAt: Date }> {
  const match = await findMatchDocument(matchId);

  if (match.creatorId !== userId) throw FORBIDDEN();

  if (match.status === 'ended') {
    throw new MatchServiceError(409, 'ALREADY_ENDED', 'Match already ended');
  }

  const endedAt = new Date();
  const matchesCol = await getMatches();
  await matchesCol.updateOne(
    { _id: new ObjectId(matchId) },
    { $set: { status: 'ended', endedAt }, $inc: { version: 1 } }
  );

  await onMatchEnded(matchId).catch((err) => logError('end-match', err));

  return { matchId, status: 'ended', endedAt };
}

const ROUND_EDIT_LOG_LABEL = 'edit-round';
const MATCH_DELETE_LOG_LABEL = 'delete-match';

const AVERAGE_TIEBREAKER_FOR = {
  'highest-first': 'higher-average',
  'lowest-first': 'lower-average',
} as const;

const AVERAGE_TIEBREAKERS = new Set<string>(Object.values(AVERAGE_TIEBREAKER_FOR));

function alignTiebreakers(
  tiebreakers: string[],
  rankPreference: keyof typeof AVERAGE_TIEBREAKER_FOR
): string[] {
  return tiebreakers.map((breaker) =>
    AVERAGE_TIEBREAKERS.has(breaker) ? AVERAGE_TIEBREAKER_FOR[rankPreference] : breaker
  );
}

export interface EditedRound {
  matchId: string;
  round: number;
  scoreCount: number;
  version: number;
}

export async function editRoundScores({
  matchId,
  userId,
  round,
  edit,
}: {
  matchId: string;
  userId: string;
  round: number;
  edit: UpdateRoundInput;
}): Promise<EditedRound> {
  const match = await findMatchDocument(matchId);
  if (match.creatorId !== userId) throw FORBIDDEN();

  if (round > match.roundsPlayed) {
    throw new MatchServiceError(404, 'ROUND_NOT_FOUND', 'Round does not exist');
  }

  const matchesCol = await getMatches();
  const scoresCol = await getScores();

  // Get existing scores for this round to maintain edit history
  const existingScores = await scoresCol
    .find({
      matchId,
      round,
    })
    .toArray();

  const existingByPlayerId = new Map(
    existingScores.map((s) => [s.playerId, s])
  );

  const { scores: scoreUpdates, dnfPlayerIds } = edit;
  const droppedOutAtThisRound = match.roster
    .filter((r) => r.status === 'dnf' && r.dnfAfterRound === round - 1)
    .map((r) => r.userId);
  const roundPlayerIds = new Set([...existingByPlayerId.keys(), ...droppedOutAtThisRound]);
  const scoredPlayerIds = scoreUpdates.map((s) => s.playerId);
  const submittedPlayerIds = [...scoredPlayerIds, ...dnfPlayerIds];

  const coversEveryRoundPlayer =
    submittedPlayerIds.length === roundPlayerIds.size &&
    new Set(submittedPlayerIds).size === roundPlayerIds.size &&
    submittedPlayerIds.every((id) => roundPlayerIds.has(id));

  if (!coversEveryRoundPlayer) {
    throw new MatchServiceError(
      400,
      'INCOMPLETE_SCORES',
      'Each player in this round needs either a score or DNF'
    );
  }

  const rejoiningPlayerIds = scoredPlayerIds.filter((id) => !existingByPlayerId.has(id));
  const newlyDnfPlayerIds = dnfPlayerIds.filter((id) => existingByPlayerId.has(id));

  if (rejoiningPlayerIds.length > 0 && round !== match.roundsPlayed) {
    throw new MatchServiceError(400, 'DNF_UNDO_NOT_LATEST', 'A DNF can only be undone on the latest round');
  }

  // Update each score with edit history, and bump version, atomically
  await withTransaction(async (session) => {
    for (const playerId of newlyDnfPlayerIds) {
      await scoresCol.deleteMany(
        { matchId, playerId, round: { $gte: round } },
        { session }
      );
      await matchesCol.updateOne(
        { _id: new ObjectId(matchId), 'roster.userId': playerId },
        {
          $set: {
            'roster.$.status': 'dnf',
            'roster.$.dnfAfterRound': round - 1,
          },
        },
        { session }
      );
    }

    for (const playerId of rejoiningPlayerIds) {
      await matchesCol.updateOne(
        { _id: new ObjectId(matchId), 'roster.userId': playerId },
        {
          $set: {
            'roster.$.status': 'active',
            'roster.$.dnfAfterRound': null,
          },
        },
        { session }
      );
    }

    for (const scoreUpdate of scoreUpdates) {
      const existing = existingByPlayerId.get(scoreUpdate.playerId);

      if (!existing) {
        await scoresCol.insertOne(
          {
            matchId,
            round,
            playerId: scoreUpdate.playerId,
            value: scoreUpdate.value,
            enteredBy: userId,
            enteredAt: new Date(),
            editHistory: [],
          },
          { session }
        );
      } else {
        const editEntry = {
          from: existing.value,
          to: scoreUpdate.value,
          at: new Date(),
          by: userId,
        };

        await scoresCol.updateOne(
          { _id: existing._id },
          {
            $set: {
              value: scoreUpdate.value,
              enteredAt: new Date(),
            },
            $push: {
              editHistory: editEntry,
            },
          },
          { session }
        );
      }
    }

    await matchesCol.updateOne(
      { _id: new ObjectId(matchId) },
      { $inc: { version: 1 } },
      { session }
    );
  });

  await notifyRoundScored({
    match,
    round,
    scores: edit.scores,
    scoredBy: userId,
    edited: true,
  }).catch((err) => logError(ROUND_EDIT_LOG_LABEL, err));

  await onRoundsChanged(matchId).catch((err) => logError(ROUND_EDIT_LOG_LABEL, err));

  return { matchId, round, scoreCount: edit.scores.length, version: match.version + 1 };
}

async function applyMatchSettings(
  matchId: string,
  match: Match,
  settings: UpdateMatchSettingsInput
): Promise<void> {
  const rankingChanged = settings.rankPreference !== match.rankPreference;
  const gameChanged =
    settings.gameType !== toGameType(match.gameType) ||
    settings.gameLabel !== (match.gameLabel ?? null);

  const matchesCol = await getMatches();
  await matchesCol.updateOne(
    { _id: match._id },
    {
      $set: {
        name: settings.name,
        nameLower: settings.name.toLowerCase(),
        rankPreference: settings.rankPreference,
        gameType: settings.gameType,
        gameLabel: settings.gameLabel,
        targetRounds: settings.targetRounds,
        ...(settings.deckCount ? { deckCount: settings.deckCount } : {}),
        ...(settings.spectatorsSeeHands !== undefined
          ? { spectatorsSeeHands: settings.spectatorsSeeHands }
          : {}),
        tiebreakers: alignTiebreakers(match.tiebreakers, settings.rankPreference),
      },
      $inc: { version: 1 },
    }
  );

  if ((rankingChanged || gameChanged) && match.roundsPlayed > 0) {
    await onRoundsChanged(matchId).catch((err) => logError('update-settings', err));
  }
}

export async function updateMatchSettings({
  matchId,
  userId,
  settings,
}: {
  matchId: string;
  userId: string;
  settings: UpdateMatchSettingsInput;
}): Promise<UpdateMatchSettingsInput & { matchId: string; version: number }> {
  const match = await findMatchDocument(matchId);
  if (match.creatorId !== userId) throw FORBIDDEN();

  await applyMatchSettings(matchId, match, settings);

  return { matchId, ...settings, version: match.version + 1 };
}

export async function renameMatch({
  matchId,
  userId,
  name,
}: {
  matchId: string;
  userId: string;
  name: string;
}): Promise<{ matchId: string; name: string; version: number }> {
  const match = await findMatchDocument(matchId);
  if (match.creatorId !== userId) throw FORBIDDEN();

  const settings = updateMatchSettingsSchema.parse({
    name,
    rankPreference: match.rankPreference,
    gameType: toGameType(match.gameType),
    gameLabel: match.gameLabel ?? undefined,
    targetRounds: match.targetRounds ?? null,
    deckCount: match.deckCount,
  });
  await applyMatchSettings(matchId, match, settings);

  return { matchId, name: settings.name, version: match.version + 1 };
}

export async function deleteMatch({
  matchId,
  userId,
}: {
  matchId: string;
  userId: string;
}): Promise<{ matchId: string; deleted: true }> {
  const match = await findMatchDocument(matchId);
  if (match.creatorId !== userId) throw FORBIDDEN();

  const matchesCol = await getMatches();
  await matchesCol.updateOne(
    { _id: new ObjectId(matchId) },
    { $set: { deletedAt: new Date() }, $inc: { version: 1 } }
  );

  await onMatchDeleted().catch((err) => logError(MATCH_DELETE_LOG_LABEL, err));

  return { matchId, deleted: true };
}

export async function getMatchStandings({
  matchId,
  userId,
  withWinForecast,
}: {
  matchId: string;
  userId: string;
  withWinForecast: boolean;
}): Promise<MatchStandingsView> {
  const match = await findMatchDocument(matchId);

  const canView =
    match.creatorId === userId ||
    match.roster.some((entry) => entry.userId === userId) ||
    (match.spectators ?? []).some((spectator) => spectator.userId === userId);
  if (!canView) throw FORBIDDEN();

  const scoresCol = await getScores();
  const scores = await scoresCol
    .find({ matchId }, { projection: { _id: 0, playerId: 1, round: 1, value: 1 } })
    .toArray();

  const leaderboard: LeaderboardEntry[] = computeMatchLeaderboard(
    match.roster,
    scores,
    match.rankPreference,
    match.tiebreakers
  );
  const players = await loadPlayers(leaderboard.map((entry) => entry.playerId));

  const winForecast =
    withWinForecast && match.status === 'active' ? await computeWinForecast(matchId, match) : null;

  return {
    id: matchId,
    name: match.name,
    status: match.status,
    roundsPlayed: match.roundsPlayed,
    targetRounds: match.targetRounds ?? null,
    standings: leaderboard.map((entry) => ({
      position: entry.position,
      player: players.get(entry.playerId) ?? { userId: entry.playerId, username: '', name: entry.name },
      total: entry.total,
      gamesWon: entry.gamesWon,
      roundsPlayed: entry.roundsPlayed,
      isDnf: entry.isDnf,
    })),
    winForecast,
  };
}

export async function listUserMatches({
  userId,
  status,
  limit,
}: {
  userId: string;
  status: Match['status'];
  limit: number;
}): Promise<MatchListItem[]> {
  const matchesCol = await getMatches();
  const docs = await matchesCol
    .find(
      {
        $or: [{ creatorId: userId }, { 'roster.userId': userId }],
        deletedAt: null,
        status,
      },
      { projection: { name: 1, status: 1, roundsPlayed: 1, createdAt: 1, endedAt: 1, roster: 1 } }
    )
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return docs.map((doc) => ({
    id: doc._id!.toString(),
    name: doc.name,
    status: doc.status,
    roundsPlayed: doc.roundsPlayed,
    createdAt: doc.createdAt,
    endedAt: doc.endedAt,
    players: activeRosterEntries(doc.roster).map((entry) => entry.userName),
  }));
}
