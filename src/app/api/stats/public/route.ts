import { success, error } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { PUBLIC_STATS_CACHE_CONTROL, PUBLIC_STATS_REVALIDATE_SECONDS } from '@/lib/domain/publicStats';
import { loadCachedPublicStats } from '@/lib/stats/publicStats';

export const revalidate = PUBLIC_STATS_REVALIDATE_SECONDS;

const ROUTE_LABEL = 'GET /api/stats/public';

export async function GET() {
  const requestId = crypto.randomUUID?.() || Date.now().toString();
  const startTime = Date.now();

  try {
    logApiRequest(requestId, ROUTE_LABEL, null, {});
    const stats = await loadCachedPublicStats();

    logApiResponse(requestId, 200, Date.now() - startTime);
    const response = success(stats);
    response.headers.set('Cache-Control', PUBLIC_STATS_CACHE_CONTROL);
    return response;
  } catch (err) {
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
