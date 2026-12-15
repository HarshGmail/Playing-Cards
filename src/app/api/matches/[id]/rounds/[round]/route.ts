import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/api/auth';
import { success, notFound, error, validationError } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { updateRoundSchema } from '@/lib/schemas/match';
import { ObjectId } from 'mongodb';
import { editRoundScores, MatchServiceError } from '@/lib/matches/service';

export const dynamic = 'force-dynamic';

/**
 * PUT /api/matches/[id]/rounds/[round]
 * Edit scores for a specific round. Only creator can edit rounds.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string; round: string } }
) {
  const startTime = Date.now();
  const requestId = crypto.randomUUID?.() || Date.now().toString();

  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof Response) {
      logApiResponse(requestId, 401, Date.now() - startTime);
      return authResult;
    }
    const { userId } = authResult;

    const body = await request.json();
    const roundNum = parseInt(params.round, 10);

    logApiRequest(requestId, `PUT /api/matches/${params.id}/rounds/${roundNum}`, userId, {
      matchId: params.id,
      round: roundNum,
      scoreCount: body.scores?.length || 0,
    });

    // Validate ObjectId format
    if (!ObjectId.isValid(params.id)) {
      logApiResponse(requestId, 404, Date.now() - startTime);
      return notFound();
    }

    // Validate round number
    if (isNaN(roundNum) || roundNum < 1) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError('Invalid round number');
    }

    // Validate request body
    const parsed = updateRoundSchema.safeParse(body);
    if (!parsed.success) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError(parsed.error.issues[0]?.message || 'Invalid input');
    }

    const edited = await editRoundScores({
      matchId: params.id,
      userId,
      round: roundNum,
      edit: parsed.data,
    });

    logApiResponse(requestId, 200, Date.now() - startTime);

    return success(edited);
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
