import { z } from 'zod';
import { findUsersByUsername } from '@/lib/matches/service';
import { loadIdentities, UNKNOWN_IDENTITY } from '@/lib/stats/identities';
import {
  defineTool,
  matchIdParam,
  normaliseUsername,
  requireKnownUsernames,
  usernameParam,
} from '../toolKit';
import { buildShowdownReview } from './review';
import { loadReviewRounds } from './loadReviewRounds';

const REVIEW_GAME_KEY = 'least-showdown';
const REVIEW_GAMES = [REVIEW_GAME_KEY] as const;
const DEFAULT_TOP_N = 10;
const MAX_TOP_N = 25;
const MAX_REVIEW_MATCHES = 50;

const DRILL_DOWN = {
  summary:
    'For per-match rates, call export_data with dataset=move_quality. For each deal, dataset=online_deals.',
  mistakes:
    'Call export_data with dataset=online_moves and matchId=<match_id>, then keep the rows where deal_number and move_index match.',
  missedShows:
    'Call export_data with dataset=online_moves and matchId=<match_id>, then read the same deal_number up to move_index to see how the hand got that low.',
};

const isoDateParam = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'must be an ISO date such as 2026-01-31');

function dateOrNull(value: string | undefined): Date | null {
  return value === undefined ? null : new Date(value);
}

async function resolvePlayerId(player: string | undefined, viewerId: string): Promise<string> {
  if (player === undefined) return viewerId;
  const requested = normaliseUsername(player);
  const found = await findUsersByUsername([requested]);
  requireKnownUsernames([requested], found);
  return found[0].userId;
}

export const analysisMcpTools = {
  showdown_review: defineTool({
    description:
      'Review your Least Showdown play from your online matches: summary rates, strengths and weaknesses, the worst moves by regret, and missed winning Shows. Pass player to review another player only in matches you both can view. Returns compact JSON with references (match_id, deal_number, move_index) for export_data.',
    inputSchema: {
      player: usernameParam
        .optional()
        .describe('Username to review. Defaults to you. Only matches you both can view count.'),
      game: z
        .enum(REVIEW_GAMES)
        .default(REVIEW_GAME_KEY)
        .describe('Game to review. Only least-showdown has online rounds.'),
      since: isoDateParam
        .optional()
        .describe('Only rounds that ended on or after this ISO date'),
      until: isoDateParam
        .optional()
        .describe('Only rounds that ended on or before this ISO date'),
      matchIds: z
        .array(matchIdParam)
        .max(MAX_REVIEW_MATCHES)
        .optional()
        .describe('Only these matches. Matches the player cannot be reviewed in are not found.'),
      topN: z
        .number()
        .int()
        .min(1)
        .max(MAX_TOP_N)
        .default(DEFAULT_TOP_N)
        .describe('How many mistakes and missed Shows to list, 1 to 25'),
    },
    handler: async ({ userId }, args) => {
      const playerId = await resolvePlayerId(args.player, userId);
      const rounds = await loadReviewRounds({
        viewerId: userId,
        targetId: playerId,
        gameKey: args.game,
        matchIds: args.matchIds ?? null,
        since: dateOrNull(args.since),
        until: dateOrNull(args.until),
      });
      const review = buildShowdownReview({ playerId, rounds, topN: args.topN });
      const identity = (await loadIdentities([playerId])).get(playerId) ?? UNKNOWN_IDENTITY;
      return {
        player: { username: identity.username, name: identity.name },
        game: args.game,
        window: { since: args.since ?? null, until: args.until ?? null },
        ...review,
        drillDown: DRILL_DOWN,
      };
    },
  }),
};
