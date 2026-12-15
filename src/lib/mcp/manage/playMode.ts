import { z } from 'zod';
import { setMatchPlayMode } from '@/lib/matches/playModeService';
import { defineTool, matchIdParam } from '../toolKit';

const PLAY_MODE_KEYS = ['online', 'track'] as const;

export const playModeMcpTools = {
  set_play_mode: defineTool({
    description:
      'Switch a match you created between online play (the app deals and runs the table) and score only (you type each round in). Online needs a game that supports it. Switching to score only is refused while a live round is in progress; cancel it with live_cancel first. Saved rounds and scores never change. Only the creator can switch.',
    inputSchema: {
      match_id: matchIdParam,
      play_mode: z
        .enum(PLAY_MODE_KEYS)
        .describe("'online' runs the table on the server; 'track' is score only"),
    },
    handler: async ({ userId }, args) => {
      const change = await setMatchPlayMode({
        matchId: args.match_id,
        userId,
        playMode: args.play_mode,
      });
      return { match_id: change.matchId, play_mode: change.playMode, version: change.version };
    },
  }),
};
