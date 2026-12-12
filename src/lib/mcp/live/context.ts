import { ObjectId } from 'mongodb';
import { canWatchMatch } from '@/lib/api/viewableMatch';
import { getMatches, type LiveGameDoc, type Match } from '@/lib/db/collections';
import { liveGameKeyFor } from '@/lib/games/playMode';
import { liveStoreFor } from '@/lib/live/registry';
import { loadDoc, type LiveGameStore } from '@/lib/live/service';
import { loadPlayers } from '@/lib/matches/service';
import { McpToolError } from '../toolKit';

export interface LiveMatchContext {
  matchId: string;
  userId: string;
  match: Match;
  store: LiveGameStore;
}

export interface PlayerName {
  id: string;
  username: string;
  name: string;
  status: string;
}

const MATCH_NOT_FOUND = 'Match not found.';
const NOT_LIVE = 'This match is not played live.';
const MATCH_ENDED = 'This match has ended.';
const NOT_SEATED = 'Only seated players can do that in this match.';

async function findVisibleMatch(matchId: string, userId: string): Promise<Match> {
  if (!ObjectId.isValid(matchId)) throw new McpToolError(MATCH_NOT_FOUND);
  const matches = await getMatches();
  const match = await matches.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match || !(await canWatchMatch(match, userId))) throw new McpToolError(MATCH_NOT_FOUND);
  return match;
}

export async function loadLiveContext(matchId: string, userId: string): Promise<LiveMatchContext> {
  const match = await findVisibleMatch(matchId, userId);
  const store = liveStoreFor(liveGameKeyFor(match.gameType, match.gameLabel));
  if (!store) throw new McpToolError(NOT_LIVE);
  return { matchId, userId, match, store };
}

export function isSeated(match: Match, userId: string): boolean {
  return match.roster.some((entry) => entry.userId === userId && entry.status === 'active');
}

export function requireSeat(context: LiveMatchContext) {
  if (!isSeated(context.match, context.userId)) throw new McpToolError(NOT_SEATED);
}

export function requireActiveMatch(context: LiveMatchContext) {
  if (context.match.status !== 'active') throw new McpToolError(MATCH_ENDED);
}

export function readTable(context: LiveMatchContext): Promise<LiveGameDoc | null> {
  return loadDoc(context.store, context.matchId);
}

export async function playersOf(context: LiveMatchContext): Promise<PlayerName[]> {
  const profiles = await loadPlayers(context.match.roster.map((entry) => entry.userId));
  return context.match.roster.map((entry) => ({
    id: entry.userId,
    username: profiles.get(entry.userId)?.username ?? '',
    name: profiles.get(entry.userId)?.name ?? entry.userName,
    status: entry.status,
  }));
}
