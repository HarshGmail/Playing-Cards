import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/api/auth';
import { success, notFound, error, forbidden } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { loadViewableMatch } from '@/lib/api/viewableMatch';
import { ratingGameFor } from '@/lib/games/catalog';
import { recordsOnTheLine, recordsSetInMatch, type Achievement } from '@/lib/domain/fastestRecords';
import { loadIdentities, UNKNOWN_IDENTITY, type PlayerIdentity } from '@/lib/stats/identities';
import { loadRecordBooksAroundMatch, toRecordHolder } from '@/lib/stats/fastestRecords';
import type { RecordChanceView, RecordSetView } from '@/types';

export const dynamic = 'force-dynamic';

function holderView(achievement: Achievement, identities: Map<string, PlayerIdentity>) {
  return toRecordHolder(achievement, identities.get(achievement.playerId) ?? UNKNOWN_IDENTITY);
}

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const requestId = crypto.randomUUID?.() || Date.now().toString();
  const startTime = Date.now();

  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof Response) {
      logApiResponse(requestId, 401, Date.now() - startTime);
      return authResult;
    }
    const { userId } = authResult;
    logApiRequest(requestId, `GET /api/matches/${params.id}/records`, userId, { matchId: params.id });

    const result = await loadViewableMatch(params.id, userId);
    if (result.status === 'not-found') {
      logApiResponse(requestId, 404, Date.now() - startTime);
      return notFound();
    }
    if (result.status === 'forbidden') {
      logApiResponse(requestId, 403, Date.now() - startTime);
      return forbidden();
    }

    const { match } = result;
    const game = ratingGameFor(match.gameType, match.gameLabel);
    const { withMatch, withoutMatch } = await loadRecordBooksAroundMatch(game.key, params.id);

    const recordsSet = [
      ...recordsSetInMatch(params.id, withMatch.matchWins.records, withoutMatch.matchWins.records),
      ...recordsSetInMatch(params.id, withMatch.gameWins.records, withoutMatch.gameWins.records),
    ];
    const chances =
      match.status === 'active'
        ? recordsOnTheLine({
            playerIds: match.roster.filter((entry) => entry.status === 'active').map((entry) => entry.userId),
            matchWinRecords: withMatch.matchWins.records,
            gameWinRecords: withMatch.gameWins.records,
            matchWinProgress: withMatch.matchWins.progress,
            gameWinProgress: withMatch.gameWins.progress,
          })
        : [];

    const identities = await loadIdentities([
      ...chances.flatMap((chance) => (chance.record ? [chance.record.playerId] : [])),
      ...recordsSet.flatMap((set) => [set.holder.playerId, ...(set.previous ? [set.previous.playerId] : [])]),
    ]);
    const nameById = new Map(match.roster.map((entry) => [entry.userId, entry.userName]));

    const chanceViews: RecordChanceView[] = chances.map((chance) => ({
      kind: chance.kind,
      threshold: chance.threshold,
      playerId: chance.playerId,
      playerName: nameById.get(chance.playerId) ?? 'Unknown',
      winsNeeded: chance.winsNeeded,
      withinGames: chance.withinGames,
      newCount: chance.newCount,
      record: chance.record ? holderView(chance.record, identities) : null,
    }));
    const recordSetViews: RecordSetView[] = recordsSet.map((set) => ({
      kind: set.kind,
      threshold: set.threshold,
      holder: holderView(set.holder, identities),
      previous: set.previous ? holderView(set.previous, identities) : null,
    }));

    logApiResponse(requestId, 200, Date.now() - startTime);
    return success({ gameName: game.name, chances: chanceViews, recordsSet: recordSetViews });
  } catch (err) {
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
