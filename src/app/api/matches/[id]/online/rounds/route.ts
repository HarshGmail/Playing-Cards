import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/api/auth';
import { error, forbidden, notFound, success } from '@/lib/api/respond';
import { loadViewableMatch } from '@/lib/api/viewableMatch';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { findRoundHistory } from '@/lib/matches/onlineShowdownHistory';

export const dynamic = 'force-dynamic';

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

    logApiRequest(requestId, `GET /api/matches/${params.id}/online/rounds`, userId, {
      matchId: params.id,
    });

    const viewable = await loadViewableMatch(params.id, userId);
    if (viewable.status === 'not-found') {
      logApiResponse(requestId, 404, Date.now() - startTime);
      return notFound();
    }
    if (viewable.status === 'forbidden') {
      logApiResponse(requestId, 403, Date.now() - startTime);
      return forbidden();
    }

    const rounds = await findRoundHistory(params.id);

    logApiResponse(requestId, 200, Date.now() - startTime);
    return success({ rounds });
  } catch (err) {
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
