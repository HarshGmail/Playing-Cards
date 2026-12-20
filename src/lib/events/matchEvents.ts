import { getNotifications } from '@/lib/db/collections';
import { notifyMany, NotificationInput } from '@/lib/notifications/create';
import { rankAmongPlayed, RatingsByGame } from '@/lib/domain/playerStats';
import {
  recordSetKey,
  recordsSetAcrossKinds,
  unannouncedRecordsSet,
  type RecordSet,
} from '@/lib/domain/fastestRecords';
import { ratingGameFor } from '@/lib/games/catalog';
import { loadRecordBooksAroundMatch } from '@/lib/stats/fastestRecords';
import { loadIdentities } from '@/lib/stats/identities';
import { recomputeMatchStandings, StandingsMatch } from '@/lib/stats/standings';
import { NewMilestones, rebuildAllPlayerStats } from '@/lib/stats/playerStats';
import { publishMatchChange } from '@/lib/realtime/bus';

const RECORD_SET_TYPE = 'record-set' as const;

function milestoneNotifications(newMilestones: NewMilestones, matchId?: string): NotificationInput[] {
  return Array.from(newMilestones).flatMap(([userId, milestones]) =>
    milestones.map((milestone) => ({
      userId,
      type: 'milestone' as const,
      payload: {
        milestoneId: milestone.id,
        title: milestone.title,
        emoji: milestone.emoji,
        metric: milestone.metric,
        threshold: milestone.threshold,
        ...(matchId ? { matchId } : {}),
      },
    }))
  );
}

export async function notifyMilestones(newMilestones: NewMilestones, matchId?: string): Promise<void> {
  await notifyMany(milestoneNotifications(newMilestones, matchId));
}

async function rebuildStatsAndNotifyMilestones(matchId?: string): Promise<RatingsByGame> {
  const { ratingsByGame, newMilestones } = await rebuildAllPlayerStats();
  await notifyMilestones(newMilestones, matchId);
  return ratingsByGame;
}

async function announcedRecordKeys(matchId: string): Promise<Set<string>> {
  const notificationsCol = await getNotifications();
  const announced = await notificationsCol
    .find({ type: RECORD_SET_TYPE, 'payload.matchId': matchId }, { projection: { 'payload.recordKey': 1 } })
    .toArray();
  return new Set(announced.map((notification) => String(notification.payload.recordKey ?? '')));
}

async function recordSetNotifications(
  matchId: string,
  match: StandingsMatch,
  recordsSet: RecordSet[]
): Promise<NotificationInput[]> {
  const game = ratingGameFor(match.gameType, match.gameLabel);
  const previousHolders = await loadIdentities(recordsSet.flatMap((record) => (record.previous ? [record.previous.playerId] : [])));
  return recordsSet.map((record) => ({
    userId: record.holder.playerId,
    type: RECORD_SET_TYPE,
    payload: {
      matchId,
      matchName: match.name,
      gameName: game.name,
      kind: record.kind,
      threshold: record.threshold,
      count: record.holder.count,
      previousName: record.previous ? previousHolders.get(record.previous.playerId)?.name ?? null : null,
      previousCount: record.previous?.count ?? null,
      recordKey: recordSetKey(record),
    },
  }));
}

async function notifyRecordsSet(matchId: string, match: StandingsMatch): Promise<void> {
  const game = ratingGameFor(match.gameType, match.gameLabel);
  const { withMatch, withoutMatch } = await loadRecordBooksAroundMatch(game.key, matchId);
  const recordsSet = recordsSetAcrossKinds(matchId, withMatch, withoutMatch);
  if (recordsSet.length === 0) return;
  const fresh = unannouncedRecordsSet(recordsSet, await announcedRecordKeys(matchId));
  await notifyMany(await recordSetNotifications(matchId, match, fresh));
}

const ROUND_CHANGE_TOPICS = ['rounds', 'match', 'records'] as const;

export async function onRoundsChanged(matchId: string): Promise<void> {
  try {
    const match = await recomputeMatchStandings(matchId);
    if (!match) return;
    await rebuildStatsAndNotifyMilestones(matchId);
    await notifyRecordsSet(matchId, match);
  } finally {
    publishMatchChange(matchId, ROUND_CHANGE_TOPICS);
  }
}

function matchWonNotifications(
  matchId: string,
  match: StandingsMatch,
  ratingsByGame: RatingsByGame
): NotificationInput[] {
  const winners = rankAmongPlayed(match.standings).filter((s) => !s.isDnf && s.rank === 1);
  const game = ratingGameFor(match.gameType, match.gameLabel);
  const gameRatings = ratingsByGame.get(game.key);
  return winners.map((winner) => {
    const rating = gameRatings?.get(winner.playerId);
    const ratedThisMatch = rating?.lastMatchId === matchId;
    return {
      userId: winner.playerId,
      type: 'match-won',
      payload: {
        matchId,
        matchName: match.name,
        roundsPlayed: match.roundsPlayed,
        gameName: game.name,
        ratingDelta: ratedThisMatch ? rating.lastDelta : null,
        newRating: ratedThisMatch ? rating.rating : null,
      },
    };
  });
}

export async function onMatchEnded(matchId: string): Promise<void> {
  try {
    const match = await recomputeMatchStandings(matchId);
    if (!match) return;
    const ratingsByGame = await rebuildStatsAndNotifyMilestones(matchId);
    await notifyRecordsSet(matchId, match);
    await notifyMany(matchWonNotifications(matchId, match, ratingsByGame));
  } finally {
    publishMatchChange(matchId, ROUND_CHANGE_TOPICS);
  }
}

export async function onMatchResumed(): Promise<void> {
  await rebuildStatsAndNotifyMilestones();
}

export async function onMatchDeleted(): Promise<void> {
  await rebuildStatsAndNotifyMilestones();
}
