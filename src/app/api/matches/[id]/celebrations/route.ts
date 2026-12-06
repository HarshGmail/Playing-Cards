import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/api/auth';
import { success, notFound, error, forbidden } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { loadViewableMatch } from '@/lib/api/viewableMatch';
import { getNotifications, type Notification } from '@/lib/db/collections';
import type { MatchCelebration, RecordCelebration } from '@/types';

export const dynamic = 'force-dynamic';

const CELEBRATION_WINDOW_MS = 30 * 60 * 1000;
const CELEBRATED_TYPES: Notification['type'][] = ['milestone', 'record-set'];

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function recordCelebrationFrom(payload: Record<string, unknown>): RecordCelebration | null {
  const kind = payload.kind;
  if (kind !== 'matchWins' && kind !== 'gameWins') return null;
  const previousCount = numberOr(payload.previousCount, 0);
  return {
    kind,
    threshold: numberOr(payload.threshold, 0),
    count: numberOr(payload.count, 0),
    previous:
      typeof payload.previousName === 'string' && previousCount > 0
        ? { name: payload.previousName, count: previousCount }
        : null,
  };
}

function celebrationFrom(notification: Notification, userName: string): MatchCelebration | null {
  const base = {
    id: notification._id!.toString(),
    userId: notification.userId,
    userName,
    createdAt: notification.createdAt.toISOString(),
  };
  if (notification.type === 'milestone') {
    return { ...base, type: 'milestone', milestoneId: String(notification.payload.milestoneId ?? '') };
  }
  const record = recordCelebrationFrom(notification.payload);
  return record ? { ...base, type: 'record', record } : null;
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
    logApiRequest(requestId, `GET /api/matches/${params.id}/celebrations`, userId, { matchId: params.id });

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
    const rosterIds = match.roster.map((entry) => entry.userId);
    const nameById = new Map(match.roster.map((entry) => [entry.userId, entry.userName]));
    const notificationsCol = await getNotifications();
    const notifications = await notificationsCol
      .find({
        type: { $in: CELEBRATED_TYPES },
        userId: { $in: rosterIds },
        'payload.matchId': params.id,
        createdAt: { $gte: new Date(Date.now() - CELEBRATION_WINDOW_MS) },
      })
      .sort({ createdAt: 1 })
      .toArray();

    const celebrations = notifications.flatMap((notification) => {
      const celebration = celebrationFrom(notification, nameById.get(notification.userId) ?? 'Someone');
      return celebration ? [celebration] : [];
    });

    logApiResponse(requestId, 200, Date.now() - startTime);
    return success({ celebrations });
  } catch (err) {
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
