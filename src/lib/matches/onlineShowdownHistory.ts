import { getOnlineShowdownRounds, type OnlineShowdownRound } from '@/lib/db/collections';
import {
  buildRoundHistory,
  roundHistoryIdFor,
  type BuildRoundHistoryInput,
} from '@/lib/domain/onlineShowdownHistory';

let indexesPromise: Promise<unknown> | null = null;

async function ensureRoundHistoryIndexes(): Promise<void> {
  if (!indexesPromise) {
    indexesPromise = getOnlineShowdownRounds()
      .then((rounds) =>
        rounds.createIndexes([
          { key: { matchId: 1, dealNumber: 1 } },
          { key: { 'players.userId': 1, endedAt: -1 } },
          { key: { 'show.userId': 1 } },
        ])
      )
      .catch((err) => {
        indexesPromise = null;
        throw err;
      });
  }
  await indexesPromise;
}

export async function saveRoundHistory(input: BuildRoundHistoryInput): Promise<void> {
  const round = buildRoundHistory(input);
  await ensureRoundHistoryIndexes();
  const rounds = await getOnlineShowdownRounds();
  await rounds.replaceOne({ _id: roundHistoryIdFor(input.matchId, input.dealNumber) }, round, {
    upsert: true,
  });
}

export async function findRoundHistory(matchId: string): Promise<OnlineShowdownRound[]> {
  await ensureRoundHistoryIndexes();
  const rounds = await getOnlineShowdownRounds();
  return rounds.find({ matchId }).sort({ dealNumber: 1 }).toArray();
}
