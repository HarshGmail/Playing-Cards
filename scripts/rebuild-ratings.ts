import { ObjectId } from 'mongodb';
import { closeMongoConnection } from '../src/lib/db/client';
import { getPlayerStats, getUsers } from '../src/lib/db/collections';
import { ensureIndexes } from '../src/lib/db/indexes';
import { buildPlayerStats } from '../src/lib/domain/playerStats';
import { displayUncertainty } from '../src/lib/domain/rating';
import { loadStandingsRecords, rebuildAllPlayerStats } from '../src/lib/stats/playerStats';

const APPLY_FLAG = '--apply';
const TOP_COUNT = 10;

interface RatingRow {
  userId: string;
  rating: number;
  uncertainty: number;
  peakRating: number;
  ratedRounds: number;
}

async function usernamesById(userIds: string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const usersCol = await getUsers();
  const users = await usersCol
    .find(
      { _id: { $in: userIds.map((id) => new ObjectId(id)) } },
      { projection: { username: 1 } }
    )
    .toArray();
  return new Map(users.map((user) => [user._id!.toString(), user.username]));
}

async function storedTop(): Promise<RatingRow[]> {
  const playerStatsCol = await getPlayerStats();
  const docs = await playerStatsCol
    .find({ gamesPlayed: { $gt: 0 } })
    .sort({ rating: -1, matchWins: -1 })
    .limit(TOP_COUNT)
    .toArray();
  return docs.map((doc) => ({
    userId: doc.userId,
    rating: doc.rating,
    uncertainty: displayUncertainty(doc.sigma),
    peakRating: doc.peakRating,
    ratedRounds: doc.ratedRounds ?? 0,
  }));
}

async function computedTop(): Promise<RatingRow[]> {
  const records = await loadStandingsRecords();
  const { stats } = buildPlayerStats(records);
  return Array.from(stats.values())
    .filter((aggregate) => aggregate.gamesPlayed > 0)
    .sort((a, b) => b.rating - a.rating || b.matchWins - a.matchWins)
    .slice(0, TOP_COUNT)
    .map((aggregate) => ({
      userId: aggregate.userId,
      rating: aggregate.rating,
      uncertainty: displayUncertainty(aggregate.sigma),
      peakRating: aggregate.peakRating,
      ratedRounds: aggregate.ratedRounds,
    }));
}

async function printTop(title: string, rows: RatingRow[]): Promise<void> {
  const names = await usernamesById(rows.map((row) => row.userId));
  console.log(title);
  console.table(
    rows.map((row, index) => ({
      place: index + 1,
      username: names.get(row.userId) ?? row.userId,
      rating: row.rating,
      uncertainty: `± ${row.uncertainty}`,
      peakRating: row.peakRating,
      ratedRounds: row.ratedRounds,
    }))
  );
}

async function dryRun(): Promise<void> {
  console.log(`Dry run (pass ${APPLY_FLAG} to write). Nothing has been changed.`);
  await printTop('Stored ratings (top 10 now)', await storedTop());
  await printTop('Recomputed ratings (top 10 after rebuild)', await computedTop());
}

async function apply(): Promise<void> {
  await ensureIndexes();
  const { newMilestones } = await rebuildAllPlayerStats();
  console.log(
    `Rebuilt ratings. Milestones newly reached by the rebuild were recorded without notifications (${newMilestones.size} players).`
  );
  await printTop('Ratings after rebuild (top 10)', await storedTop());
}

async function main(): Promise<void> {
  if (process.argv.includes(APPLY_FLAG)) {
    await apply();
  } else {
    await dryRun();
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeMongoConnection());
