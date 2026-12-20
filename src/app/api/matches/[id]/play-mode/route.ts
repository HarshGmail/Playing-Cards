import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/api/auth';
import { error, success, validationError } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { setMatchPlayMode } from '@/lib/matches/playModeService';
import { MatchServiceError } from '@/lib/matches/service';
import { setPlayModeSchema } from '@/lib/schemas/match';
import { publishMatchChange } from '@/lib/realtime/bus';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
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

    logApiRequest(requestId, `POST /api/matches/${params.id}/play-mode`, userId, {
      matchId: params.id,
    });

    const parsed = setPlayModeSchema.safeParse(body);
    if (!parsed.success) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError(parsed.error.issues[0]?.message || 'Invalid input');
    }

    const change = await setMatchPlayMode({
      matchId: params.id,
      userId,
      playMode: parsed.data.playMode,
    });

    publishMatchChange(params.id, ['match', 'live', 'online']);
    logApiResponse(requestId, 200, Date.now() - startTime);
    return success(change);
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
