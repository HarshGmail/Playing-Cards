import { NextRequest } from 'next/server';
import { z } from 'zod';
import { success, validationError, error } from '@/lib/api/respond';
import { logApiRequest, logApiResponse, logError } from '@/lib/logger';
import { requireAuth } from '@/lib/api/auth';
import { ALL_GAMES_KEY, PRIMARY_RATING_GAME, RATING_GAME_KEY_PATTERN } from '@/lib/games/catalog';
import { leaderboardFor } from '@/lib/stats/leaderboardQuery';
import { loadRatedGames } from '@/lib/stats/ratingGames';
import type { LeaderboardMetric } from '@/types';

const LEADERBOARD_METRICS = ['rating', 'winPct', 'gameWinPct', 'matchWins', 'gamesWon'] as const satisfies readonly LeaderboardMetric[];

export const dynamic = 'force-dynamic';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

const gameKeySchema = z
  .string()
  .refine((key) => key === ALL_GAMES_KEY || RATING_GAME_KEY_PATTERN.test(key))
  .default(PRIMARY_RATING_GAME.key);

const querySchema = z.object({
  scope: z.enum(['friends', 'global']).default('friends'),
  metric: z.enum(LEADERBOARD_METRICS).default('rating'),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  game: gameKeySchema,
});

export async function GET(request: NextRequest) {
  const requestId = crypto.randomUUID?.() || Date.now().toString();
  const startTime = Date.now();

  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof Response) {
      logApiResponse(requestId, 401, Date.now() - startTime);
      return authResult;
    }
    const { userId } = authResult;

    const searchParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    logApiRequest(requestId, 'GET /api/leaderboard', userId, searchParams);

    const parsed = querySchema.safeParse(searchParams);
    if (!parsed.success) {
      logApiResponse(requestId, 400, Date.now() - startTime);
      return validationError(
        `scope must be friends|global, metric ${LEADERBOARD_METRICS.join('|')}, limit 1-100, game a lowercase slug or ${ALL_GAMES_KEY}`
      );
    }
    const { scope, metric, limit, game } = parsed.data;

    const [result, games] = await Promise.all([
      leaderboardFor({ scope, viewerId: userId, metric, gameKey: game, limit }),
      loadRatedGames(),
    ]);

    logApiResponse(requestId, 200, Date.now() - startTime);
    return success({ ...result, games });
  } catch (err) {
    logError(requestId, err);
    logApiResponse(requestId, 500, Date.now() - startTime);
    return error('Internal server error', 'INTERNAL_ERROR', 500);
  }
}
