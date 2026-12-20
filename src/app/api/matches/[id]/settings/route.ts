import { NextRequest } from 'next/server';
import { ObjectId } from 'mongodb';
import { requireAuth } from '@/lib/api/auth';
import { success, notFound, error, validationError } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { updateMatchSettingsSchema } from '@/lib/schemas/match';
import { refreshLiveTableVersion } from '@/lib/live/refreshTable';
import { MatchServiceError, updateMatchSettings } from '@/lib/matches/service';
import { publishMatchChange } from '@/lib/realtime/bus';

export const dynamic = 'force-dynamic';

const SPECTATOR_VIEW_LOG_LABEL = 'match-settings-spectator-view';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestId = crypto.randomUUID?.() || Date.now().toString();
  const startTime = Date.now();

  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof Response) {
      logApiResponse(requestId, 401, Date.now() - startTime);
      return authResult;
    }
    const { userId } = authResult;

    const body = await request.json().catch(() => ({}));

    logApiRequest(requestId, `PATCH /api/matches/${params.id}/settings`, userId, {
      matchId: params.id,
    });

    if (!ObjectId.isValid(params.id)) {
      logApiResponse(requestId, 404, Date.now() - startTime);
      return notFound();
    }

    const parsed = updateMatchSettingsSchema.safeParse(body);
    if (!parsed.success) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError(parsed.error.issues[0]?.message || 'Invalid input');
    }

    const saved = await updateMatchSettings({
      matchId: params.id,
      userId,
      settings: parsed.data,
    });
    if (parsed.data.spectatorsSeeHands !== undefined) {
      await refreshLiveTableVersion(params.id).catch((err) => logError(SPECTATOR_VIEW_LOG_LABEL, err));
    }

    publishMatchChange(params.id, ['match', 'live', 'online']);
    logApiResponse(requestId, 200, Date.now() - startTime);
    return success(saved);
  } catch (err) {
    if (err instanceof MatchServiceError) {
      logApiResponse(requestId, err.status, Date.now() - startTime);
      return error(err.message, err.code, err.status);
    }
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
