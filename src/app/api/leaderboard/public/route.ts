import { success, error } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { PUBLIC_LEADERBOARD_CACHE_CONTROL } from '@/lib/domain/publicLeaderboard';
import { loadPublicLeaderboard } from '@/lib/stats/publicLeaderboard';

export const dynamic = 'force-dynamic';

const ROUTE_LABEL = 'GET /api/leaderboard/public';

export async function GET() {
  const requestId = crypto.randomUUID?.() || Date.now().toString();
  const startTime = Date.now();

  try {
    logApiRequest(requestId, ROUTE_LABEL, null, {});
    const rows = await loadPublicLeaderboard();

    logApiResponse(requestId, 200, Date.now() - startTime);
    const response = success({ rows });
    response.headers.set('Cache-Control', PUBLIC_LEADERBOARD_CACHE_CONTROL);
    return response;
  } catch (err) {
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
