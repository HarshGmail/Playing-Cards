import { z } from 'zod';
import { createMatchSchema, MAX_TARGET_ROUNDS } from '@/lib/schemas/match';
import {
  createMatch,
  endMatch,
  findUsersByUsername,
  getActiveRoster,
  getMatchStandings,
  listFriends,
  listUserMatches,
  MatchStandingsView,
  StandingRow,
  submitRound,
} from '@/lib/matches/service';
import { describeDataCsv } from './export/describeData';
import { describeFiltersCsv } from './export/describeFilters';
import { AGGREGATE_FUNCTIONS, DATASET_KEYS, SORT_ORDERS } from './export/dictionary';
import { ALL_GAMES_FILTER, isValidGameFilter } from './export/gameFilter';
import { exportData } from './export/exportData';
import { definedEntries, exclusiveUntil } from './export/queryInput';
import type { ExportQuery } from './export/query';
import {
  defineTool,
  defaultMatchName,
  LEAST_COUNT_TIEBREAKERS,
  matchIdParam,
  McpToolError,
  normaliseUsername,
  playerJson,
  requireKnownUsernames,
  usernameParam,
} from './toolKit';

export { McpToolError };
export type { RegisteredTool, ToolContext } from './toolKit';

const MAX_MATCH_PLAYERS = 20;
const MAX_ROUND_SCORE = 99999;
const DEFAULT_MATCH_LIST_LIMIT = 10;
const MAX_MATCH_LIST_LIMIT = 50;
const DEFAULT_EXPORT_LIMIT = 500;
const MAX_EXPORT_LIMIT = 1000;
const MAX_EXPORT_CURSOR_LENGTH = 4096;
const MAX_EXPORT_GAMES = 10;
const MAX_EXPORT_MATCH_IDS = 50;
const MAX_EXPORT_FIELDS = 30;
const MAX_EXPORT_GROUP_COLUMNS = 5;
const MAX_EXPORT_AGGREGATES = 10;
const MAX_EXPORT_COLUMN_NAME = 40;
const MAX_EXPORT_OUTCOME_LENGTH = 40;

const exportGameFilter = z
  .string()
  .refine(isValidGameFilter, 'game must be "all", "other" or a lowercase game key such as "uno"');

const exportColumnName = z.string().trim().min(1).max(MAX_EXPORT_COLUMN_NAME);

const exportNumber = (label: string) =>
  z.number().int().min(1).describe(`${label}, counting from 1`);

const exportInputSchema = {
  dataset: z.enum(DATASET_KEYS).describe('Which dataset to export'),
  game: z
    .union([exportGameFilter, z.array(exportGameFilter).min(1).max(MAX_EXPORT_GAMES)])
    .default(ALL_GAMES_FILTER)
    .describe(
      'Game key such as least-count or uno-flip, or a list of them. "other" = games outside the named list. Default all.'
    ),
  matchId: matchIdParam.optional().describe('Only this match. Matches you cannot view are not found.'),
  matchIds: z
    .array(matchIdParam)
    .min(1)
    .max(MAX_EXPORT_MATCH_IDS)
    .optional()
    .describe('Only these matches, up to 50. Matches you cannot view are skipped.'),
  since: z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), 'since must be an ISO date such as 2026-01-31')
    .optional()
    .describe('Only matches created on or after this ISO date'),
  until: z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), 'until must be an ISO date such as 2026-01-31')
    .optional()
    .describe('Only matches created before this ISO date or time. A bare date includes that whole day.'),
  player: usernameParam
    .optional()
    .describe('Only rows where this player is involved. On matches: the player is in the roster.'),
  opponent: usernameParam
    .optional()
    .describe('Only matches where the player (default you) and this opponent both played.'),
  dealFrom: exportNumber('First deal number').optional(),
  dealTo: exportNumber('Last deal number').optional(),
  roundFrom: exportNumber('First round number').optional(),
  roundTo: exportNumber('Last round number').optional(),
  outcome: z
    .string()
    .trim()
    .min(1)
    .max(MAX_EXPORT_OUTCOME_LENGTH)
    .optional()
    .describe(
      'matches: won, lost, dnf (for the player, default you). online_deals: show_correct, show_wrong, no_show. online_moves: show, pick_open, pick_closed, no_pick. Use describe_filters to see which datasets accept it.'
    ),
  minRegret: z
    .number()
    .min(0)
    .optional()
    .describe('Only moves or players with regret at or above this. move_quality and online_moves only.'),
  maxRegret: z
    .number()
    .min(0)
    .optional()
    .describe('Only moves or players with regret at or below this. move_quality and online_moves only.'),
  fields: z
    .array(exportColumnName)
    .min(1)
    .max(MAX_EXPORT_FIELDS)
    .optional()
    .describe('Columns to return, in this order. Default: every column. Names from describe_data.'),
  orderBy: exportColumnName
    .optional()
    .describe('Sort by this column. Rows keep paging with nextCursor.'),
  order: z.enum(SORT_ORDERS).optional().describe('asc (default) or desc. Needs orderBy.'),
  groupBy: z
    .array(exportColumnName)
    .min(1)
    .max(MAX_EXPORT_GROUP_COLUMNS)
    .optional()
    .describe('Group rows by these columns. Needs aggregate.'),
  aggregate: z
    .array(z.object({ column: exportColumnName, fn: z.enum(AGGREGATE_FUNCTIONS) }))
    .min(1)
    .max(MAX_EXPORT_AGGREGATES)
    .optional()
    .describe(
      'Summaries as {column, fn}, fn one of count, sum, avg, min, max. Numeric columns for all but count. Output columns are named fn_column, such as avg_score. Ignores limit and cursor.'
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_EXPORT_LIMIT)
    .default(DEFAULT_EXPORT_LIMIT)
    .describe('Rows per page, 1 to 1000'),
  cursor: z
    .string()
    .min(1)
    .max(MAX_EXPORT_CURSOR_LENGTH)
    .optional()
    .describe('nextCursor from the previous page; omit for the first page'),
};

const exportArgsSchema = z.object(exportInputSchema);

type ExportArgs = z.infer<typeof exportArgsSchema>;

function advancedExportRequest(args: ExportArgs): { query: Partial<ExportQuery> } | Record<string, never> {
  const query = definedEntries<Partial<ExportQuery>>({
    matchIds: args.matchIds,
    until: args.until ? exclusiveUntil(args.until) : undefined,
    player: args.player,
    opponent: args.opponent,
    dealFrom: args.dealFrom,
    dealTo: args.dealTo,
    roundFrom: args.roundFrom,
    roundTo: args.roundTo,
    outcome: args.outcome,
    minRegret: args.minRegret,
    maxRegret: args.maxRegret,
    fields: args.fields,
    orderBy: args.orderBy,
    order: args.order,
    groupBy: args.groupBy,
    aggregate: args.aggregate,
  });
  return Object.keys(query).length > 0 ? { query } : {};
}

function standingJson(row: StandingRow) {
  return {
    position: row.position,
    username: row.player.username,
    name: row.player.name,
    total: row.total,
    games_won: row.gamesWon,
    rounds_played: row.roundsPlayed,
    dnf: row.isDnf,
  };
}

function winChancesJson(view: MatchStandingsView) {
  if (!view.winForecast) return null;
  const usernameById = new Map(view.standings.map((row) => [row.player.userId, row.player.username]));
  return {
    target_rounds: view.winForecast.targetRounds,
    games_played: view.winForecast.gamesPlayed,
    remaining_games: view.winForecast.remainingGames,
    players: view.winForecast.players.map((player) => ({
      username: usernameById.get(player.playerId) ?? '',
      win_chance_pct: Math.round(player.winProbability * 100),
    })),
  };
}

export const mcpTools = {
  list_friends: defineTool({
    description: 'List your Playing Cards friends who can be added to a match. Returns usernames and display names.',
    inputSchema: {},
    handler: async ({ userId }) => {
      const friends = await listFriends(userId);
      return { friends: friends.map(playerJson) };
    },
  }),

  create_match: defineTool({
    description:
      'Create a card night match and invite players by username. Each invitee must accept in Playing Cards before rounds can be scored. Least Count: lowest total wins.',
    inputSchema: {
      players: z
        .array(usernameParam)
        .min(1)
        .max(MAX_MATCH_PLAYERS)
        .describe('Usernames to invite. You are added automatically.'),
      target_rounds: z
        .number()
        .int()
        .min(1)
        .max(MAX_TARGET_ROUNDS)
        .optional()
        .describe('Planned number of rounds. Enables win chances.'),
      name: z.string().trim().min(3).max(50).optional().describe('Match name. Defaults to "Card night" and today’s date.'),
    },
    handler: async ({ userId, origin }, args) => {
      const requested = args.players.map(normaliseUsername);
      const invitees = await findUsersByUsername(requested);
      requireKnownUsernames(requested, invitees);

      const input = createMatchSchema.parse({
        name: args.name ?? defaultMatchName(),
        creatorRole: 'score-and-play',
        rankPreference: 'lowest-first',
        gameType: 'least-count',
        tiebreakers: LEAST_COUNT_TIEBREAKERS,
        players: invitees.map((player) => player.userId),
        spectatorIds: [],
        targetRounds: args.target_rounds ?? null,
      });
      const created = await createMatch(userId, input);

      return {
        match_id: created.id,
        name: created.name,
        match_url: `${origin}/matches/${created.id}`,
        invited: invitees.map(playerJson),
        pending_invites: created.invitedCount,
      };
    },
  }),

  add_round: defineTool({
    description:
      'Add one round’s scores to a match you created. Every active player needs a score. Least Count: lower is better. Returns the round number and standings.',
    inputSchema: {
      match_id: matchIdParam,
      scores: z
        .record(usernameParam, z.number().int().min(0).max(MAX_ROUND_SCORE))
        .describe('Each active player’s score for this round, keyed by username'),
    },
    handler: async ({ userId }, args) => {
      const scoreByUsername = new Map(
        Object.entries(args.scores).map(([username, value]) => [normaliseUsername(username), value])
      );
      const requested = Array.from(scoreByUsername.keys());
      const scorers = await findUsersByUsername(requested);
      requireKnownUsernames(requested, scorers);

      const roster = await getActiveRoster(args.match_id, userId);
      const missing = roster.filter((player) => !scoreByUsername.has(player.username));
      if (missing.length > 0) {
        throw new McpToolError(`Missing a score for: ${missing.map((player) => player.username).join(', ')}`);
      }

      const notPlaying = scorers.filter((scorer) => !roster.some((player) => player.userId === scorer.userId));
      if (notPlaying.length > 0) {
        throw new McpToolError(
          `Not an active player in this match: ${notPlaying.map((scorer) => scorer.username).join(', ')}`
        );
      }

      const round = await submitRound({
        matchId: args.match_id,
        userId,
        scores: scorers.map((scorer) => ({
          playerId: scorer.userId,
          value: scoreByUsername.get(scorer.username) ?? 0,
        })),
      });
      const view = await getMatchStandings({ matchId: args.match_id, userId, withWinForecast: false });

      return {
        match_id: round.matchId,
        round: round.round,
        standings: view.standings.map(standingJson),
      };
    },
  }),

  get_standings: defineTool({
    description:
      'Get a match leaderboard: positions, totals, games won and rounds played. When the match has a planned round count, also returns win chances. Least Count: lowest total is first.',
    inputSchema: {
      match_id: matchIdParam,
    },
    handler: async ({ userId }, args) => {
      const view = await getMatchStandings({ matchId: args.match_id, userId, withWinForecast: true });
      return {
        match_id: view.id,
        name: view.name,
        status: view.status,
        rounds_played: view.roundsPlayed,
        target_rounds: view.targetRounds,
        standings: view.standings.map(standingJson),
        win_chances: winChancesJson(view),
      };
    },
  }),

  list_my_matches: defineTool({
    description: 'List matches you created or play in, newest first.',
    inputSchema: {
      status: z.enum(['active', 'ended']).default('active').describe('Which matches to list'),
      limit: z
        .number()
        .int()
        .min(1)
        .max(MAX_MATCH_LIST_LIMIT)
        .default(DEFAULT_MATCH_LIST_LIMIT)
        .describe('How many matches to return'),
    },
    handler: async ({ userId }, args) => {
      const matches = await listUserMatches({ userId, status: args.status, limit: args.limit });
      return {
        matches: matches.map((match) => ({
          match_id: match.id,
          name: match.name,
          status: match.status,
          rounds_played: match.roundsPlayed,
          created_at: match.createdAt.toISOString(),
          ended_at: match.endedAt ? match.endedAt.toISOString() : null,
          players: match.players,
        })),
      };
    },
  }),

  end_match: defineTool({
    description:
      'End a match you created. Players receive their results and the final standings are returned. Only the creator can end a match.',
    inputSchema: {
      match_id: matchIdParam,
    },
    handler: async ({ userId }, args) => {
      const ended = await endMatch({ matchId: args.match_id, userId });
      const view = await getMatchStandings({ matchId: args.match_id, userId, withWinForecast: false });
      return {
        match_id: ended.matchId,
        status: ended.status,
        ended_at: ended.endedAt.toISOString(),
        standings: view.standings.map(standingJson),
      };
    },
  }),

  describe_data: defineTool({
    description:
      'Describe the datasets export_data can return, as CSV with one row per column: dataset, column, type and meaning. Call this first to learn the schema.',
    inputSchema: {},
    handler: async () => describeDataCsv(),
  }),

  export_data: defineTool({
    description:
      'Export your data as CSV, one page at a time. Covers every match you can view (your matches and matches your friends play in) plus your own stats. Narrow it with filters, pick columns with fields, sort with orderBy, or summarise with groupBy and aggregate. Returns JSON with csv, nextCursor (null on the last page) and rows. Call describe_data for column meanings and describe_filters for the filters each dataset accepts.',
    inputSchema: exportInputSchema,
    handler: async ({ userId }, args) =>
      exportData({
        viewerId: userId,
        dataset: args.dataset,
        game: args.game,
        matchId: args.matchId ?? null,
        since: args.since ? new Date(args.since) : null,
        limit: args.limit,
        cursor: args.cursor ?? null,
        ...advancedExportRequest(args),
      }),
  }),

  describe_filters: defineTool({
    description:
      'Describe the filters, outcomes and optional columns that export_data accepts for each dataset, as CSV with one row per dataset: dataset, filters, outcomes, optional_columns. Lists are pipe-separated. Call this before export_data when you need a filter.',
    inputSchema: {},
    handler: async () => describeFiltersCsv(),
  }),
};

export type McpToolName = keyof typeof mcpTools;
