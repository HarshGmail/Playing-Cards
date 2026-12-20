import { closeMongoConnection } from '../src/lib/db/client';
import { getNotifications, getUsers } from '../src/lib/db/collections';
import { currentMoveNotice } from '../src/lib/moved/moveNotice';
import {
  MOVE_ANNOUNCEMENT_LOOKUP,
  moveAnnouncementInputs,
  usersStillToNotify,
} from '../src/lib/moved/announcement';
import { notifyMany } from '../src/lib/notifications/create';

const CONFIRM_FLAG = '--yes';

async function everyUserId(): Promise<string[]> {
  const users = await getUsers();
  const docs = await users.find({}, { projection: { _id: 1 } }).toArray();
  return docs.map((doc) => String(doc._id));
}

async function main(): Promise<void> {
  const notice = currentMoveNotice(null);
  if (notice.kind === 'none') {
    throw new Error(
      'NEXT_PUBLIC_MOVED_TO_URL and NEXT_PUBLIC_OLD_SITE_CLOSES_ON must both be set in .env.local'
    );
  }

  const notificationsCol = await getNotifications();
  const alreadyNotifiedIds = await notificationsCol.distinct('userId', MOVE_ANNOUNCEMENT_LOOKUP);
  const userIds = await everyUserId();
  const pendingIds = usersStillToNotify(userIds, alreadyNotifiedIds);

  const summary = {
    users: userIds.length,
    alreadyNotified: alreadyNotifiedIds.length,
    toNotify: pendingIds.length,
  };

  if (!process.argv.includes(CONFIRM_FLAG)) {
    console.log(
      JSON.stringify({ ...summary, sent: false, hint: `run again with ${CONFIRM_FLAG} to send` })
    );
    return;
  }

  await notifyMany(moveAnnouncementInputs(pendingIds, notice));
  console.log(JSON.stringify({ ...summary, sent: true }));
}

main()
  .then(async () => {
    await closeMongoConnection();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error(err);
    await closeMongoConnection();
    process.exit(1);
  });
