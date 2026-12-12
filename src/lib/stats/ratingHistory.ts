import { ObjectId } from 'mongodb';
import { getMatches } from '@/lib/db/collections';
import { ratedRoundsForGame } from '@/lib/domain/playerStats';
import { ratingHistoryFor } from '@/lib/domain/rating';
import type { RatingHistoryEntry } from '@/types';
import { loadStandingsRecords } from './playerStats';

const UNNAMED_MATCH = 'Match';

async function loadMatchNames(matchIds: string[]): Promise<Map<string, string>> {
  if (matchIds.length === 0) return new Map();
  const matchesCol = await getMatches();
  const matches = await matchesCol
    .find(
      { _id: { $in: matchIds.map((id) => new ObjectId(id)) } },
      { projection: { name: 1 } }
    )
    .toArray();
  return new Map(matches.map((match) => [match._id!.toString(), match.name]));
}

export async function loadRatingHistory(
  userId: string,
  gameKey: string
): Promise<RatingHistoryEntry[]> {
  const ratedRounds = ratedRoundsForGame(await loadStandingsRecords(), gameKey);
  const history = ratingHistoryFor(ratedRounds, userId);
  const names = await loadMatchNames(history.map((point) => point.matchId));

  return history.map((point) => ({
    matchId: point.matchId,
    matchName: names.get(point.matchId) ?? UNNAMED_MATCH,
    round: point.round,
    endedAt: point.at.toISOString(),
    rating: point.rating,
    delta: point.delta,
  }));
}
