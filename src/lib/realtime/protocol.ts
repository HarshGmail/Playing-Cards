import { z } from 'zod';

export const REALTIME_PATH = '/ws';
export const ME_CHANNEL = 'me';

export const MATCH_TOPICS = ['rounds', 'match', 'live', 'online', 'roster', 'records'] as const;
export const USER_TOPICS = ['notifications', 'invites'] as const;

export type MatchTopic = (typeof MATCH_TOPICS)[number];
export type UserTopic = (typeof USER_TOPICS)[number];

export type RealtimeChange =
  | { scope: 'match'; matchId: string; topics: readonly MatchTopic[] }
  | { scope: 'user'; userId: string; topics: readonly UserTopic[] };

export type RealtimeRoom = { kind: 'match'; matchId: string } | { kind: 'me' };

export type ServerFrame =
  | { type: 'changed'; matchId: string; topics: MatchTopic[] }
  | { type: 'changed'; channel: typeof ME_CHANNEL; topics: UserTopic[] };

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const subscriptionTypeSchema = z.enum(['subscribe', 'unsubscribe']);

const clientMatchFrameSchema = z.object({
  type: subscriptionTypeSchema,
  matchId: objectIdSchema,
});

const clientMeFrameSchema = z.object({
  type: subscriptionTypeSchema,
  channel: z.literal(ME_CHANNEL),
});

export const clientFrameSchema = z.union([clientMatchFrameSchema, clientMeFrameSchema]);

export type ClientFrame = z.infer<typeof clientFrameSchema>;

const serverMatchFrameSchema = z.object({
  type: z.literal('changed'),
  matchId: objectIdSchema,
  topics: z.array(z.enum(MATCH_TOPICS)),
});

const serverMeFrameSchema = z.object({
  type: z.literal('changed'),
  channel: z.literal(ME_CHANNEL),
  topics: z.array(z.enum(USER_TOPICS)),
});

export const serverFrameSchema = z.union([serverMatchFrameSchema, serverMeFrameSchema]);

function parseFrame<T>(schema: z.ZodType<T>, raw: string): T | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = schema.safeParse(json);
  return result.success ? result.data : null;
}

export function parseClientFrame(raw: string): ClientFrame | null {
  return parseFrame(clientFrameSchema, raw);
}

export function parseServerFrame(raw: string): ServerFrame | null {
  return parseFrame(serverFrameSchema, raw);
}

export function roomOfFrame(frame: ClientFrame): RealtimeRoom {
  return 'matchId' in frame ? { kind: 'match', matchId: frame.matchId } : { kind: 'me' };
}

export function subscriptionFrame(type: ClientFrame['type'], room: RealtimeRoom): ClientFrame {
  return room.kind === 'match' ? { type, matchId: room.matchId } : { type, channel: ME_CHANNEL };
}

export function matchRoomKey(matchId: string): string {
  return `match:${matchId}`;
}

export function userRoomKey(userId: string): string {
  return `user:${userId}`;
}

export function roomKeyForSubscription(room: RealtimeRoom, userId: string): string {
  return room.kind === 'match' ? matchRoomKey(room.matchId) : userRoomKey(userId);
}

export function roomKeyForChange(change: RealtimeChange): string {
  return change.scope === 'match' ? matchRoomKey(change.matchId) : userRoomKey(change.userId);
}

export function clientRoomId(room: RealtimeRoom): string {
  return room.kind === 'match' ? matchRoomKey(room.matchId) : ME_CHANNEL;
}

export function serverFrameFor(change: RealtimeChange): ServerFrame {
  return change.scope === 'match'
    ? { type: 'changed', matchId: change.matchId, topics: [...change.topics] }
    : { type: 'changed', channel: ME_CHANNEL, topics: [...change.topics] };
}

export function realtimeUrlFor(location: { protocol: string; host: string }): string {
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${location.host}${REALTIME_PATH}`;
}
