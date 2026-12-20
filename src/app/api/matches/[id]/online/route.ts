import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/api/auth';
import { error, success, validationError } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { MatchServiceError } from '@/lib/matches/service';
import {
  cancelOnlineRound,
  dealOnlineRound,
  dismissOnlineCoach,
  endOnlineDemo,
  playOnlineTurn,
  pollOnlineGame,
  showOnline,
  skipOnlineDemo,
  startOnlineDemo,
  type OnlineShowdownGameView,
} from '@/lib/matches/onlineShowdown';
import {
  onlineActionSchema,
  onlinePollQuerySchema,
  type OnlineActionInput,
} from '@/lib/schemas/onlineShowdown';
import { publishMatchChange } from '@/lib/realtime/bus';

export const dynamic = 'force-dynamic';

function newRequestId(): string {
  return crypto.randomUUID?.() || Date.now().toString();
}

function serviceErrorResponse(requestId: string, startTime: number, err: unknown) {
  if (err instanceof MatchServiceError) {
    logApiResponse(requestId, err.status, Date.now() - startTime);
    return error(err.message, err.code, err.status);
  }
  logError(requestId, err);
  logApiResponse(requestId, 500, Date.now() - startTime);
  return error('Internal server error', 'INTERNAL_ERROR', 500);
}

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const requestId = newRequestId();
  const startTime = Date.now();

  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof Response) {
      logApiResponse(requestId, 401, Date.now() - startTime);
      return authResult;
    }
    const { userId } = authResult;

    const parsed = onlinePollQuerySchema.safeParse({
      v: request.nextUrl.searchParams.get('v') ?? undefined,
      wait: request.nextUrl.searchParams.get('wait') ?? undefined,
    });
    if (!parsed.success) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError('Invalid poll request');
    }

    logApiRequest(requestId, `GET /api/matches/${params.id}/online`, userId, {
      matchId: params.id,
      knownVersion: parsed.data.v ?? null,
    });

    const result = await pollOnlineGame({
      matchId: params.id,
      userId,
      knownVersion: parsed.data.v ?? null,
    });

    logApiResponse(requestId, 200, Date.now() - startTime);
    return success(result);
  } catch (err) {
    return serviceErrorResponse(requestId, startTime, err);
  }
}

function runAction(
  matchId: string,
  userId: string,
  input: OnlineActionInput
): Promise<OnlineShowdownGameView> {
  const action = { matchId, userId, expectedVersion: input.version };
  switch (input.action) {
    case 'deal':
      return dealOnlineRound(action);
    case 'cancel':
      return cancelOnlineRound(action);
    case 'show':
      return showOnline(action);
    case 'put-down':
      return playOnlineTurn({ ...action, move: { discard: input.discard, pick: input.pick } });
    case 'start-demo':
      return startOnlineDemo(action);
    case 'skip-demo':
      return skipOnlineDemo(action);
    case 'end-demo':
      return endOnlineDemo(action);
    case 'dismiss-coach':
      return dismissOnlineCoach({ ...action, stepId: input.stepId });
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const requestId = newRequestId();
  const startTime = Date.now();

  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof Response) {
      logApiResponse(requestId, 401, Date.now() - startTime);
      return authResult;
    }
    const { userId } = authResult;

    const body = await request.json().catch(() => ({}));
    logApiRequest(requestId, `POST /api/matches/${params.id}/online`, userId, {
      matchId: params.id,
      action: body?.action,
    });

    const parsed = onlineActionSchema.safeParse(body);
    if (!parsed.success) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError(parsed.error.issues[0]?.message || 'Invalid input');
    }

    const game = await runAction(params.id, userId, parsed.data);

    publishMatchChange(params.id, ['online']);
    logApiResponse(requestId, 200, Date.now() - startTime);
    return success({ game });
  } catch (err) {
    return serviceErrorResponse(requestId, startTime, err);
  }
}
