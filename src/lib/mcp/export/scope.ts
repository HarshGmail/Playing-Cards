import { ObjectId, type Document } from 'mongodb';
import { getMatches, getUsers, type Match } from '@/lib/db/collections';
import { ratingGameFor } from '@/lib/games/catalog';
import { isVisibleToViewer } from '@/lib/domain/matchAccess';
import { viewerAndFriendIds } from '@/lib/stats/friends';
import { gameKeyMatchesAny } from './gameFilter';
import { idOf } from './rows';

export interface ExportScope {
  viewerId: string;
  viewerAndFriends: string[];
  games: string[];
  matchId: string | null;
  matchIds: string[];
  since: Date | null;
  until: Date | null;
  participantIds: string[];
  unmatched: boolean;
}

export type ScopeOptions = Omit<ExportScope, 'viewerAndFriends'>;

export interface MatchBatch {
  matches: Match[];
  nextMatchId: string | null;
}

const EMPTY_BATCH: MatchBatch = { matches: [], nextMatchId: null };

let spectatorIndexPromise: Promise<unknown> | null = null;

function ensureSpectatorIndex(): Promise<unknown> {
  if (!spectatorIndexPromise) {
    spectatorIndexPromise = getMatches()
      .then((matches) => matches.createIndex({ 'spectators.userId': 1 }))
      .catch((err) => {
        spectatorIndexPromise = null;
        throw err;
      });
  }
  return spectatorIndexPromise;
}

export async function buildExportScope(options: ScopeOptions): Promise<ExportScope> {
  const [viewerAndFriends] = await Promise.all([
    viewerAndFriendIds(options.viewerId),
    ensureSpectatorIndex(),
  ]);
  return { ...options, viewerAndFriends };
}

export function matchGameKey(match: Pick<Match, 'gameType' | 'gameLabel'>): string {
  return ratingGameFor(match.gameType, match.gameLabel).key;
}

function visibilityClause(scope: ExportScope): Document {
  const { viewerId, viewerAndFriends } = scope;
  return {
    deletedAt: null,
    $or: [
      { creatorId: viewerId },
      { 'roster.userId': viewerId },
      { 'spectators.userId': viewerId },
      { creatorId: { $in: viewerAndFriends } },
      { 'roster.userId': { $in: viewerAndFriends } },
    ],
  };
}

function scopedFilter(scope: ExportScope, fromMatchId: string | null): Document {
  const clauses: Document[] = [visibilityClause(scope)];
  if (scope.matchId !== null) clauses.push({ _id: new ObjectId(scope.matchId) });
  if (scope.matchIds.length > 0) {
    clauses.push({ _id: { $in: scope.matchIds.map((id) => new ObjectId(id)) } });
  }
  if (scope.since !== null) clauses.push({ createdAt: { $gte: scope.since } });
  if (scope.until !== null) clauses.push({ createdAt: { $lt: scope.until } });
  if (fromMatchId !== null) clauses.push({ _id: { $gte: new ObjectId(fromMatchId) } });
  return { $and: clauses };
}

function hasEveryParticipant(match: Match, participantIds: string[]): boolean {
  return participantIds.every((participantId) =>
    match.roster.some((entry) => entry.userId === participantId)
  );
}

function isInScope(match: Match, scope: ExportScope): boolean {
  return (
    isVisibleToViewer(match, scope.viewerId, scope.viewerAndFriends) &&
    hasEveryParticipant(match, scope.participantIds) &&
    gameKeyMatchesAny(matchGameKey(match), scope.games)
  );
}

export async function fetchMatchBatch(
  scope: ExportScope,
  fromMatchId: string | null,
  size: number
): Promise<MatchBatch> {
  if (scope.unmatched) return EMPTY_BATCH;
  const matchesCol = await getMatches();
  const fetched = await matchesCol
    .find(scopedFilter(scope, fromMatchId))
    .sort({ _id: 1 })
    .limit(size + 1)
    .toArray();
  const page = fetched.slice(0, size);
  const nextMatchId = fetched.length > size ? idOf(fetched[size]) : null;
  return { matches: page.filter((match) => isInScope(match, scope)), nextMatchId };
}

export async function fetchScopedMatches(scope: ExportScope): Promise<Match[]> {
  if (scope.unmatched) return [];
  const matchesCol = await getMatches();
  const fetched = await matchesCol.find(scopedFilter(scope, null)).sort({ _id: 1 }).toArray();
  return fetched.filter((match) => isInScope(match, scope));
}

export async function matchIsInScope(scope: ExportScope): Promise<boolean> {
  const matchesCol = await getMatches();
  const match = await matchesCol.findOne(scopedFilter(scope, null));
  return match !== null && isVisibleToViewer(match, scope.viewerId, scope.viewerAndFriends);
}

export async function resolveUsername(username: string): Promise<string | null> {
  const usersCol = await getUsers();
  const user = await usersCol.findOne({ username }, { projection: { _id: 1 } });
  return user?._id ? user._id.toString() : null;
}
