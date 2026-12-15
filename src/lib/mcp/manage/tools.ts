import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { canWatchMatch } from '@/lib/api/viewableMatch';
import { getMatches } from '@/lib/db/collections';
import { addFriendDirectly } from '@/lib/matches/addFriendDirectly';
import {
  deleteMatch,
  editRoundScores,
  findUsersByUsername,
  renameMatch,
  type MatchPlayer,
} from '@/lib/matches/service';
import { matchNameSchema, updateRoundSchema } from '@/lib/schemas/match';
import {
  defineTool,
  matchIdParam,
  McpToolError,
  normaliseUsername,
  playerJson,
  requireKnownUsernames,
  usernameParam,
} from '../toolKit';

const MATCH_NOT_FOUND = 'Match not found.';

async function requireVisibleMatch(matchId: string, userId: string): Promise<void> {
  if (!ObjectId.isValid(matchId)) throw new McpToolError(MATCH_NOT_FOUND);
  const matches = await getMatches();
  const match = await matches.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match || !(await canWatchMatch(match, userId))) throw new McpToolError(MATCH_NOT_FOUND);
}

async function playerIdsByUsername(usernames: string[]): Promise<Map<string, string>> {
  const requested = Array.from(new Set(usernames));
  const players: MatchPlayer[] = await findUsersByUsername(requested);
  requireKnownUsernames(requested, players);
  return new Map(players.map((player) => [player.username, player.userId]));
}

async function findKnownPlayer(username: string): Promise<MatchPlayer> {
  const players = await findUsersByUsername([username]);
  requireKnownUsernames([username], players);
  const player = players.find((candidate) => candidate.username === username);
  if (!player) throw new McpToolError(`Unknown username: ${username}`);
  return player;
}

export const manageMcpTools = {
  edit_round_scores: defineTool({
    description:
      'Correct the scores of one round in a match you created. Send every player in that round with the corrected score, and dnf_usernames for anyone who dropped out after it. Only the creator can edit, the same as in the app. The edit keeps the score history and recalculates the standings. It does not change wrong-show flags.',
    inputSchema: {
      match_id: matchIdParam,
      round: z.number().int().min(1).describe('Round number to correct, counting from 1'),
      scores: z
        .array(
          z.object({
            username: usernameParam,
            value: z.number().int().describe('Corrected score for this round'),
          })
        )
        .min(1)
        .describe('Every player in the round with their score'),
      dnf_usernames: z
        .array(usernameParam)
        .default([])
        .describe('Players who dropped out after this round, as the app shows them'),
    },
    handler: async ({ userId }, args) => {
      await requireVisibleMatch(args.match_id, userId);

      const scores = args.scores.map((score) => ({
        username: normaliseUsername(score.username),
        value: score.value,
      }));
      const dnfUsernames = args.dnf_usernames.map(normaliseUsername);
      const playerIds = await playerIdsByUsername([...scores.map((score) => score.username), ...dnfUsernames]);

      const edit = updateRoundSchema.parse({
        scores: scores.map((score) => ({ playerId: playerIds.get(score.username), value: score.value })),
        dnfPlayerIds: dnfUsernames.map((username) => playerIds.get(username)),
      });
      const edited = await editRoundScores({
        matchId: args.match_id,
        userId,
        round: args.round,
        edit,
      });

      return {
        match_id: edited.matchId,
        round: edited.round,
        version: edited.version,
        scores,
        dnf_usernames: dnfUsernames,
      };
    },
  }),

  rename_match: defineTool({
    description:
      'Rename a match you created. The name must be 3 to 50 characters. Only the name changes: the game, rank preference, target rounds and deck count stay as they are.',
    inputSchema: {
      match_id: matchIdParam,
      name: matchNameSchema.describe('New match name, 3 to 50 characters'),
    },
    handler: async ({ userId }, args) => {
      await requireVisibleMatch(args.match_id, userId);
      const renamed = await renameMatch({ matchId: args.match_id, userId, name: args.name });
      return { match_id: renamed.matchId, name: renamed.name };
    },
  }),

  delete_match: defineTool({
    description:
      'Delete a match you created, for every player. It disappears from the app, from list_my_matches, from standings and from exports. Use it only for a match created by mistake. There is no restore in the app or through these tools. The app asks for confirmation before deleting, but this tool does not, so confirm with the user first.',
    inputSchema: {
      match_id: matchIdParam,
    },
    handler: async ({ userId }, args) => {
      await requireVisibleMatch(args.match_id, userId);
      const deleted = await deleteMatch({ matchId: args.match_id, userId });
      return { match_id: deleted.matchId, deleted: deleted.deleted };
    },
  }),

  add_player_directly: defineTool({
    description:
      'Add one of your friends to a match you created straight away, with no invite. They are told they were added and can play at once. Only the creator can add, and only accepted friends. To invite anyone else, use add_player.',
    inputSchema: {
      match_id: matchIdParam,
      username: usernameParam.describe('Username of one of your friends'),
    },
    handler: async ({ userId }, args) => {
      await requireVisibleMatch(args.match_id, userId);
      const friend = await findKnownPlayer(normaliseUsername(args.username));
      const added = await addFriendDirectly({
        matchId: args.match_id,
        creatorId: userId,
        friendId: friend.userId,
      });
      return {
        match_id: args.match_id,
        added: playerJson(friend),
        joined_at_round: added.joinedAtRound,
        status: 'added',
      };
    },
  }),
};

export type ManageMcpToolName = keyof typeof manageMcpTools;
