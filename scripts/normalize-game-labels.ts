import { ObjectId } from 'mongodb';
import { closeMongoConnection } from '../src/lib/db/client';
import { getMatches, getNotifications } from '../src/lib/db/collections';
import { canonicalGameLabel } from '../src/lib/games/catalog';
import { notifyMilestones } from '../src/lib/events/matchEvents';
import { rebuildAllPlayerStats } from '../src/lib/stats/playerStats';

const APPLY_FLAG = '--apply';

interface Relabel {
  matchId: string;
  from: string;
  to: string;
}

async function findRelabels(): Promise<Relabel[]> {
  const matchesCol = await getMatches();
  const matches = await matchesCol
    .find({ gameType: 'other', gameLabel: { $type: 'string' } }, { projection: { name: 1, gameLabel: 1 } })
    .toArray();
  return matches.flatMap((match) => {
    const from = match.gameLabel as string;
    const to = canonicalGameLabel(from.trim());
    return to === from ? [] : [{ matchId: match._id!.toString(), from, to }];
  });
}

async function applyRelabel(relabel: Relabel): Promise<number> {
  const matchesCol = await getMatches();
  await matchesCol.updateOne(
    { _id: new ObjectId(relabel.matchId), gameLabel: relabel.from },
    { $set: { gameLabel: relabel.to } }
  );
  const notificationsCol = await getNotifications();
  const updated = await notificationsCol.updateMany(
    { 'payload.matchId': relabel.matchId, 'payload.gameName': relabel.from },
    { $set: { 'payload.gameName': relabel.to } }
  );
  return updated.modifiedCount;
}

async function main(): Promise<void> {
  const apply = process.argv.includes(APPLY_FLAG);
  console.log(apply ? 'Normalising game labels' : `Dry run (pass ${APPLY_FLAG} to write)`);

  const relabels = await findRelabels();
  for (const relabel of relabels) {
    console.log(`  match ${relabel.matchId}: "${relabel.from}" -> "${relabel.to}"`);
  }
  console.log(`Matches to relabel: ${relabels.length}`);
  if (!apply || relabels.length === 0) return;

  for (const relabel of relabels) {
    const notifications = await applyRelabel(relabel);
    console.log(`  match ${relabel.matchId}: relabelled, ${notifications} notifications updated`);
  }

  const { newMilestones } = await rebuildAllPlayerStats();
  await notifyMilestones(newMilestones);
  console.log(`Rebuilt player stats; new milestones: ${newMilestones.size}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeMongoConnection());
