import type { NotificationInput } from '@/lib/notifications/create';
import type { MoveNoticeDetails } from './moveNotice';

export const MOVE_ANNOUNCEMENT_KEY = 'playing-cards-moved';

export const MOVE_ANNOUNCEMENT_LOOKUP = {
  type: 'announcement' as const,
  'payload.announcement': MOVE_ANNOUNCEMENT_KEY,
};

export function moveAnnouncementInputs(
  userIds: readonly string[],
  notice: MoveNoticeDetails
): NotificationInput[] {
  return userIds.map((userId) => ({
    userId,
    type: 'announcement',
    payload: {
      announcement: MOVE_ANNOUNCEMENT_KEY,
      title: "We've moved",
      body: `Playing Cards now lives at ${notice.newHost}. The old address closes on ${notice.closesOnLabel}.`,
      url: `${notice.newOrigin}/`,
    },
  }));
}

export function usersStillToNotify(
  allUserIds: readonly string[],
  alreadyNotifiedIds: readonly string[]
): string[] {
  const notified = new Set(alreadyNotifiedIds);
  return allUserIds.filter((userId) => !notified.has(userId));
}
