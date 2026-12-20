import { getNotifications, Notification } from '@/lib/db/collections';
import { logger } from '@/lib/logger';
import { sendPushToUsers, PushPayload } from '@/lib/push/send';
import { formatNotification } from './format';
import { publishMatchChange } from '@/lib/realtime/bus';
import { publishUserChange } from '@/lib/realtime/bus';
import type { UserTopic } from '@/lib/realtime/protocol';

/**
 * How long a per-round notification lives. Round chatter is only interesting
 * while the game is still fresh, and a busy match produces one document per
 * player per round — left unbounded that is the fastest-growing collection in
 * the app.
 */
export const EPHEMERAL_NOTIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_NOTIFICATION_TTL_MS = 2 * 24 * 60 * 60 * 1000;

/** Types swept by the TTL index a day after they are created. */
const EPHEMERAL_TYPES = new Set<Notification['type']>(['round-scored', 'game-time']);

export const KEEP_UNTIL_READ_TYPES: Notification['type'][] = ['milestone', 'record-set', 'avatar-removed', 'announcement'];

const KEEP_UNTIL_READ = new Set<Notification['type']>(KEEP_UNTIL_READ_TYPES);

/**
 * ensureIndexes() is a one-shot migration helper that nothing calls at runtime,
 * so the TTL index cannot be assumed to exist in a given database. Expiry is a
 * requirement of these notifications rather than an optimisation, so ensure it
 * here — memoised, because createIndex is idempotent but not free.
 */
let ttlIndexPromise: Promise<unknown> | null = null;

async function ensureTtlIndex(): Promise<void> {
  if (!ttlIndexPromise) {
    ttlIndexPromise = getNotifications()
      .then((col) => col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }))
      .catch((err) => {
        // Don't cache the failure — the next write should try again.
        ttlIndexPromise = null;
        throw err;
      });
  }
  await ttlIndexPromise;
}

export interface NotificationInput {
  userId: string;
  type: Notification['type'];
  payload: Record<string, unknown>;
}

/**
 * Insert a batch of notifications, each with its own recipient and payload.
 *
 * Notifications are a side effect of the action that produced them, never the
 * point of it: callers await this *after* their own write has committed, and
 * treat a failure here as loggable rather than fatal. A round that scored fine
 * should not report failure because a notification insert did.
 */
export async function notifyMany(inputs: NotificationInput[]): Promise<void> {
  if (inputs.length === 0) return;

  const now = new Date();
  await ensureTtlIndex();

  const notificationsCol = await getNotifications();
  await notificationsCol.insertMany(
    inputs.map((input) => ({
      userId: input.userId,
      type: input.type,
      payload: input.payload,
      read: false,
      createdAt: now,
      expiresAt: expiresAtOnInsert(input.type, now),
    }))
  );

  publishNotificationChanges(inputs);
  await deliverPush(inputs);
}

function ttlMsFor(type: Notification['type']): number {
  return EPHEMERAL_TYPES.has(type)
    ? EPHEMERAL_NOTIFICATION_TTL_MS
    : DEFAULT_NOTIFICATION_TTL_MS;
}

function expiresAtOnInsert(type: Notification['type'], now: Date): Date | null {
  if (KEEP_UNTIL_READ.has(type)) return null;
  return new Date(now.getTime() + ttlMsFor(type));
}

export function expiresAtOnRead(now: Date = new Date()): Date {
  return new Date(now.getTime() + DEFAULT_NOTIFICATION_TTL_MS);
}

function groupPayloadsByUser(inputs: NotificationInput[]): Map<string, PushPayload[]> {
  const payloadsByUserId = new Map<string, PushPayload[]>();
  for (const input of inputs) {
    const { title, body, url } = formatNotification(input);
    const payloads = payloadsByUserId.get(input.userId) ?? [];
    payloads.push({ title, body, url, tag: input.type });
    payloadsByUserId.set(input.userId, payloads);
  }
  return payloadsByUserId;
}

const INVITE_NOTIFICATION_TYPES = new Set<Notification['type']>([
  'match-invite',
  'match-invite-accepted',
  'match-invite-declined',
]);

function publishNotificationChanges(inputs: NotificationInput[]): void {
  const topicsByUser = new Map<string, Set<UserTopic>>();
  for (const input of inputs) {
    const topics = topicsByUser.get(input.userId) ?? new Set<UserTopic>(['notifications']);
    if (INVITE_NOTIFICATION_TYPES.has(input.type)) topics.add('invites');
    topicsByUser.set(input.userId, topics);
  }
  for (const [userId, topics] of topicsByUser) {
    publishUserChange(userId, [...topics]);
  }
}

async function deliverPush(inputs: NotificationInput[]): Promise<void> {
  await sendPushToUsers(groupPayloadsByUser(inputs)).catch((err) => {
    logger.warn('Push fan-out failed', { message: err instanceof Error ? err.message : String(err) });
  });
}

/** Fan one payload out to several recipients, de-duplicating the list. */
export async function notifyUsers(
  userIds: string[],
  type: Notification['type'],
  payload: Record<string, unknown>
): Promise<void> {
  const recipients = Array.from(new Set(userIds));
  return notifyMany(recipients.map((userId) => ({ userId, type, payload })));
}

/** Single-recipient convenience wrapper around notifyMany. */
export async function notifyUser(
  userId: string,
  type: Notification['type'],
  payload: Record<string, unknown>
): Promise<void> {
  return notifyMany([{ userId, type, payload }]);
}
