import { getOnlineShowdownRounds, type Match, type OnlineShowdownRound } from '@/lib/db/collections';
import { isVisibleToViewer } from '@/lib/domain/matchAccess';
import { viewerAndFriendIds } from '@/lib/stats/friends';
import { idOf } from '../export/rows';
import { buildExportScope, fetchScopedMatches, matchGameKey } from '../export/scope';
import { McpToolError } from '../toolKit';

export interface ReviewRoundsRequest {
  viewerId: string;
  targetId: string;
  gameKey: string;
  matchIds: string[] | null;
  since: Date | null;
  until: Date | null;
}

const MATCH_NOT_FOUND_MESSAGE = 'Match not found, or you cannot view it.';

function endedWithin(round: OnlineShowdownRound, since: Date | null, until: Date | null): boolean {
  const endedAt = new Date(round.endedAt).getTime();
  const afterStart = since === null || endedAt >= since.getTime();
  const beforeEnd = until === null || endedAt <= until.getTime();
  return afterStart && beforeEnd;
}

async function matchesVisibleToBoth(request: ReviewRoundsRequest): Promise<Match[]> {
  const scope = await buildExportScope({
    viewerId: request.viewerId,
    games: [request.gameKey],
    matchId: null,
    matchIds: [],
    since: null,
    until: null,
    participantIds: [],
    unmatched: false,
  });
  const visible = (await fetchScopedMatches(scope)).filter(
    (match) => matchGameKey(match) === request.gameKey
  );
  if (request.targetId === request.viewerId) return visible;
  const targetFriends = await viewerAndFriendIds(request.targetId);
  return visible.filter((match) => isVisibleToViewer(match, request.targetId, targetFriends));
}

function restrictToMatchIds(matches: Match[], matchIds: string[]): Match[] {
  const available = new Set(matches.map(idOf));
  if (matchIds.some((matchId) => !available.has(matchId))) {
    throw new McpToolError(MATCH_NOT_FOUND_MESSAGE);
  }
  const requested = new Set(matchIds);
  return matches.filter((match) => requested.has(idOf(match)));
}

export async function loadReviewRounds(request: ReviewRoundsRequest): Promise<OnlineShowdownRound[]> {
  const matches = await matchesVisibleToBoth(request);
  const reviewable =
    request.matchIds === null ? matches : restrictToMatchIds(matches, request.matchIds);
  if (reviewable.length === 0) return [];
  const roundsCol = await getOnlineShowdownRounds();
  const rounds = await roundsCol
    .find({ matchId: { $in: reviewable.map(idOf) } })
    .sort({ matchId: 1, dealNumber: 1 })
    .toArray();
  return rounds.filter((round) => endedWithin(round, request.since, request.until));
}
