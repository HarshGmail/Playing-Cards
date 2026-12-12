import { z } from 'zod';
import { gameDisplayName, GAMES, LEAST_SHOWDOWN, UNO_CLASSIC } from '@/lib/games/catalog';
import {
  DEFAULT_DECK_COUNT,
  liveGameKeyFor,
  liveOptionsForGame,
  MAX_DECK_COUNT,
} from '@/lib/games/playMode';
import { createMatchSchema, MAX_TARGET_ROUNDS } from '@/lib/schemas/match';
import { runLiveAction } from '@/lib/live/actions';
import { liveStoreFor } from '@/lib/live/registry';
import { legalActionsFor } from '@/lib/live/legalActions';
import { pollLiveGame, readLiveGame, type LiveGameStore } from '@/lib/live/service';
import type { LiveGameView } from '@/lib/live/engine';
import type { LiveGameDoc } from '@/lib/db/collections';
import { createMatch, findUsersByUsername, listFriends } from '@/lib/matches/service';
import { inviteFriendToMatch } from '@/lib/matches/inviteFriend';
import {
  defaultMatchName,
  defineTool,
  LEAST_COUNT_TIEBREAKERS,
  matchIdParam,
  McpToolError,
  normaliseUsername,
  playerJson,
  requireKnownUsernames,
  usernameParam,
  type ToolContext,
} from '../toolKit';
import { actionIdFor } from './actionIds';
import {
  loadLiveContext,
  playersOf,
  readTable,
  requireActiveMatch,
  requireSeat,
  type LiveMatchContext,
} from './context';
import { compactText, legalActionsResult, liveViewContent } from './format';
import { GAME_RULES_KEYS, rulesTextFor } from './gameRules';

const MAX_MATCH_PLAYERS = 20;
const MAX_WAIT_SECONDS = 20;
const MS_PER_SECOND = 1000;
const STALE_TABLE_MESSAGE = 'The table changed since you read it. Call live_view or live_legal_actions again.';
const NOT_LEGAL_MESSAGE = 'That action is not legal right now. Call live_legal_actions for the current list.';
const ACTION_CHOICE_MESSAGE = 'Send either action_id or action, not both.';
const DECK_COUNT_MESSAGE = 'deck_count applies only to online games that use decks.';
const LIVE_CREATE_GAMES = {
  'least-count': {
    gameType: 'least-count',
    gameLabel: undefined,
    rankPreference: GAMES['least-count'].defaultRankPreference,
  },
  'least-showdown': {
    gameType: 'other',
    gameLabel: LEAST_SHOWDOWN.label,
    rankPreference: LEAST_SHOWDOWN.defaultRankPreference,
  },
  uno: {
    gameType: 'other',
    gameLabel: UNO_CLASSIC.label,
    rankPreference: UNO_CLASSIC.defaultRankPreference,
  },
} as const;
const LIVE_CREATE_GAME_KEYS = ['least-count', 'least-showdown', 'uno'] as const;
const PLAY_MODE_KEYS = ['track', 'online'] as const;

type ActionArgs = { action_id?: string; action?: Record<string, unknown> };

function isActionObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function legalActionsOf(context: LiveMatchContext, doc: LiveGameDoc | null): Record<string, unknown>[] {
  if (!doc?.table) return [];
  return legalActionsFor(context.store.engine, doc.table, context.userId).filter(isActionObject);
}

async function viewPayload(context: LiveMatchContext, view: LiveGameView<unknown>): Promise<string> {
  return compactText(liveViewContent(view, context.userId, await playersOf(context)));
}

function moveFor(context: LiveMatchContext, doc: LiveGameDoc | null, args: ActionArgs): unknown {
  const byId = args.action_id !== undefined;
  if (byId === (args.action !== undefined)) throw new McpToolError(ACTION_CHOICE_MESSAGE);
  if (!byId) return args.action;
  const move = legalActionsOf(context, doc).find((action) => actionIdFor(action) === args.action_id);
  if (!move) throw new McpToolError(NOT_LEGAL_MESSAGE);
  return move;
}

function hostCommand(action: 'deal' | 'cancel') {
  return async ({ userId }: ToolContext, args: { match_id: string }) => {
    const context = await loadLiveContext(args.match_id, userId);
    requireActiveMatch(context);
    const doc = await readTable(context);
    const game = await runLiveAction(context.store, context.matchId, userId, {
      action,
      version: doc?.version ?? 0,
    });
    return viewPayload(context, game);
  };
}

function canPlayOnline(store: LiveGameStore | null): boolean {
  return store?.engine.candidateActions !== undefined;
}

export const liveMcpTools = {
  live_view: defineTool({
    description:
      'Show a live table from your seat: your hand, the open cards, scores, phase and whose turn it is. Returns compact JSON or CSV, whichever is shorter. Other players hands stay hidden.',
    inputSchema: {
      match_id: matchIdParam,
    },
    handler: async ({ userId }, args) => {
      const context = await loadLiveContext(args.match_id, userId);
      return viewPayload(context, await readLiveGame(context.store, { matchId: context.matchId, userId }));
    },
  }),

  live_legal_actions: defineTool({
    description:
      'List the moves you can make right now as CSV, one row per legal action with an action_id to pass to live_act. Empty when it is not your turn or the round is over.',
    inputSchema: {
      match_id: matchIdParam,
    },
    handler: async ({ userId }, args) => {
      const context = await loadLiveContext(args.match_id, userId);
      requireSeat(context);
      requireActiveMatch(context);
      const doc = await readTable(context);
      return { version: doc?.version ?? 0, ...legalActionsResult(legalActionsOf(context, doc)) };
    },
  }),

  live_act: defineTool({
    description:
      'Make one move from your seat. Pass action_id from live_legal_actions (preferred), or a full action object the game validates. Returns the table after the move, or a readable error.',
    inputSchema: {
      match_id: matchIdParam,
      action_id: z.string().min(1).max(64).optional().describe('action_id from live_legal_actions'),
      action: z
        .record(z.string(), z.unknown())
        .optional()
        .describe('Full action object, for example {"type":"show"}'),
      version: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Table version you read. The move is refused if the table has moved on.'),
    },
    handler: async ({ userId }, args) => {
      const context = await loadLiveContext(args.match_id, userId);
      requireSeat(context);
      requireActiveMatch(context);
      const doc = await readTable(context);
      const version = doc?.version ?? 0;
      if (args.version !== undefined && args.version !== version) throw new McpToolError(STALE_TABLE_MESSAGE);
      const move = moveFor(context, doc, args);
      const game = await runLiveAction(context.store, context.matchId, userId, {
        action: 'play',
        version,
        move,
      });
      return viewPayload(context, game);
    },
  }),

  live_wait: defineTool({
    description: `Wait up to ${MAX_WAIT_SECONDS} seconds for the table to change after the version you last saw. Returns the new table with your_turn, or unchanged when nothing happened.`,
    inputSchema: {
      match_id: matchIdParam,
      version: z.number().int().min(0).describe('Version from your last view or move'),
      seconds: z
        .number()
        .int()
        .min(1)
        .default(MAX_WAIT_SECONDS)
        .describe(`How long to wait, capped at ${MAX_WAIT_SECONDS}`),
    },
    handler: async ({ userId }, args) => {
      const context = await loadLiveContext(args.match_id, userId);
      const result = await pollLiveGame(context.store, {
        matchId: context.matchId,
        userId,
        knownVersion: args.version,
        wait: true,
        timeoutMs: Math.min(args.seconds, MAX_WAIT_SECONDS) * MS_PER_SECOND,
      });
      if (result.unchanged) return { unchanged: true, version: result.version };
      return viewPayload(context, result.game);
    },
  }),

  live_deal: defineTool({
    description: 'Deal the next round of a live match. Only the match creator can deal.',
    inputSchema: {
      match_id: matchIdParam,
    },
    handler: hostCommand('deal'),
  }),

  live_cancel: defineTool({
    description: 'Cancel the round in progress without recording it. Only the match creator can cancel.',
    inputSchema: {
      match_id: matchIdParam,
    },
    handler: hostCommand('cancel'),
  }),

  live_create_match: defineTool({
    description:
      'Create a match for a game, invite players by username, and optionally play it live (play_mode online) so the table runs on Playing Cards. Invitees must accept before they can play.',
    inputSchema: {
      players: z
        .array(usernameParam)
        .min(1)
        .max(MAX_MATCH_PLAYERS)
        .describe('Usernames to invite. You are added automatically.'),
      game: z.enum(LIVE_CREATE_GAME_KEYS).describe('least-showdown and uno can be played live'),
      play_mode: z.enum(PLAY_MODE_KEYS).default('track').describe('online plays the table on the server'),
      deck_count: z
        .number()
        .int()
        .min(1)
        .max(MAX_DECK_COUNT)
        .optional()
        .describe('Decks in the shoe, for online games that use decks'),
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
      const game = LIVE_CREATE_GAMES[args.game];
      const online = args.play_mode === 'online';
      const label = gameDisplayName(game.gameType, game.gameLabel);
      if (online && !canPlayOnline(liveStoreFor(liveGameKeyFor(game.gameType, game.gameLabel)))) {
        throw new McpToolError(`${label} cannot be played online through MCP yet.`);
      }
      const usesDecks = liveOptionsForGame(game.gameType, game.gameLabel).includes('deckCount');
      if (args.deck_count !== undefined && !(online && usesDecks)) throw new McpToolError(DECK_COUNT_MESSAGE);

      const requested = args.players.map(normaliseUsername);
      const invitees = await findUsersByUsername(requested);
      requireKnownUsernames(requested, invitees);

      const input = createMatchSchema.parse({
        name: args.name ?? defaultMatchName(),
        creatorRole: 'score-and-play',
        rankPreference: game.rankPreference,
        gameType: game.gameType,
        gameLabel: game.gameLabel,
        tiebreakers: LEAST_COUNT_TIEBREAKERS,
        players: invitees.map((player) => player.userId),
        spectatorIds: [],
        targetRounds: args.target_rounds ?? null,
        playMode: args.play_mode,
        deckCount: args.deck_count ?? DEFAULT_DECK_COUNT,
      });
      const created = await createMatch(userId, input);

      return {
        match_id: created.id,
        name: created.name,
        match_url: `${origin}/matches/${created.id}`,
        game: args.game,
        play_mode: input.playMode,
        deck_count: online && usesDecks ? input.deckCount : null,
        invited: invitees.map(playerJson),
        pending_invites: created.invitedCount,
      };
    },
  }),

  add_player: defineTool({
    description:
      'Invite one of your friends to a match you created. They must accept in Playing Cards before they can play. Only the match creator can add players.',
    inputSchema: {
      match_id: matchIdParam,
      username: usernameParam,
    },
    handler: async ({ userId }, args) => {
      const username = normaliseUsername(args.username);
      const friend = (await listFriends(userId)).find((player) => player.username === username);
      if (!friend) throw new McpToolError('No friend has that username.');
      const invite = await inviteFriendToMatch({ matchId: args.match_id, creatorId: userId, friend });
      return {
        match_id: args.match_id,
        invited: playerJson(friend),
        invite_id: invite?.inviteId ?? null,
        status: 'invited',
      };
    },
  }),

  game_rules: defineTool({
    description:
      'Read the rules of a game as plain text: least-showdown or uno (classic UNO). Use it to learn the rules before choosing moves.',
    inputSchema: {
      game: z.enum(GAME_RULES_KEYS).describe('Game key'),
    },
    handler: async (_context, args) => rulesTextFor(args.game),
  }),
};

export type LiveMcpToolName = keyof typeof liveMcpTools;
