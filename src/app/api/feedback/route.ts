import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/api/auth';
import { success, error, validationError } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { getFeedback } from '@/lib/db/collections';
import { submitFeedbackSchema } from '@/lib/schemas/feedback';
import {
  canSubmitFeedback,
  FEEDBACK_LIMIT_PER_DAY,
  FEEDBACK_WINDOW_MS,
} from '@/lib/feedback/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID?.() || Date.now().toString();
  const startTime = Date.now();

  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof Response) {
      logApiResponse(requestId, 401, Date.now() - startTime);
      return authResult;
    }
    const { userId } = authResult;
    logApiRequest(requestId, 'POST /api/feedback', userId, {});

    const body = await request.json().catch(() => null);
    const parsed = submitFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError(parsed.error.issues[0]?.message || 'Invalid input');
    }

    const now = new Date();
    const feedbackCol = await getFeedback();
    const recentCount = await feedbackCol.countDocuments({
      userId,
      createdAt: { $gte: new Date(now.getTime() - FEEDBACK_WINDOW_MS) },
    });
    if (!canSubmitFeedback(recentCount)) {
      logApiResponse(requestId, 429, Date.now() - startTime);
      return error(
        `You can send ${FEEDBACK_LIMIT_PER_DAY} feedback messages per day. Try again tomorrow.`,
        'RATE_LIMITED',
        429
      );
    }

    await feedbackCol.insertOne({
      userId,
      category: parsed.data.category,
      message: parsed.data.message,
      page: parsed.data.page ?? null,
      createdAt: now,
    });

    logApiResponse(requestId, 200, Date.now() - startTime);
    return success({ ok: true });
  } catch (err) {
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
