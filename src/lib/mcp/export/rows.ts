import type {
  AchievedMilestoneDoc,
  GameRating,
  Match,
  OnlineShowdownRound,
  PlayerStats,
  Score,
} from '@/lib/db/collections';
import type { CsvCell } from '@/lib/csv/encode';
import { ratingGameFor } from '@/lib/games/catalog';
import { parseMove } from '@/lib/domain/onlineShowdownHistory';
import type { PlayerMoveQuality } from '@/lib/domain/moveQuality';
import type { FastestRecord, RecordKind } from '@/lib/domain/fastestRecords';
import { findMilestone } from '@/lib/domain/milestones';
import { emptyFormatRecord, emptyPlayerStreaks, ZERO_PLAYER_STATS } from '@/lib/domain/playerStats';
import { displayUncertainty } from '@/lib/domain/rating';
import { dayKey, liveDayStreak } from '@/lib/domain/streaks';
import type { PlayerIdentity } from '@/lib/stats/identities';
import { ALL_GAMES_FILTER, gameKeyMatchesAny, includesAllGames } from './gameFilter';

export type CsvRow = Record<string, CsvCell>;
export type IdentityMap = Map<string, PlayerIdentity>;
export type StandingRow = NonNullable<Match['standings']>[number];

type StatsSource = Omit<PlayerStats, 'userId' | '_id' | 'updatedAt' | 'milestones'> & {
  milestones?: AchievedMilestoneDoc[];
};

const DECIMAL_PLACES = 2;
const DECIMAL_SCALE = 10 ** DECIMAL_PLACES;

export function idOf(doc: { _id?: { toString(): string } }): string {
  return doc._id!.toString();
}

function isoOf(value: Date | string): string {
  return new Date(value).toISOString();
}

function usernameOf(identities: IdentityMap, userId: string): string {
  return identities.get(userId)?.username ?? '';
}

function decimalOrBlank(value: number | null): CsvCell {
  return value === null ? '' : Math.round(value * DECIMAL_SCALE) / DECIMAL_SCALE;
}

function winRate(gamesWon: number, gamesPlayed: number): number {
  return gamesPlayed > 0 ? gamesWon / gamesPlayed : 0;
}

export function viewerRoleOf(
  match: Pick<Match, 'creatorId' | 'roster' | 'spectators'>,
  viewerId: string
): string {
  if (match.creatorId === viewerId) return 'creator';
  if (match.roster.some((entry) => entry.userId === viewerId)) return 'player';
  if ((match.spectators ?? []).some((spectator) => spectator.userId === viewerId))
    return 'spectator';
  return 'viewer';
}

export function matchRow(match: Match, viewerId: string): CsvRow {
  const standing = match.standings?.find((row) => row.playerId === viewerId);
  return {
    match_id: idOf(match),
    name: match.name,
    game: ratingGameFor(match.gameType, match.gameLabel).key,
    status: match.status,
    created_at: isoOf(match.createdAt),
    ended_at: match.endedAt ? isoOf(match.endedAt) : '',
    rounds_played: match.roundsPlayed,
    rank_preference: match.rankPreference,
    your_position: standing?.position ?? '',
    your_total: standing?.total ?? '',
    your_role: viewerRoleOf(match, viewerId),
  };
}

export function sortedStandingsOf(match: Match): StandingRow[] {
  return [...(match.standings ?? [])].sort((a, b) => a.position - b.position);
}

export function standingRow(matchId: string, row: StandingRow, identities: IdentityMap): CsvRow {
  return {
    match_id: matchId,
    position: row.position,
    player_username: usernameOf(identities, row.playerId),
    total: row.total,
    games_won: row.gamesWon,
    rounds_played: row.roundsPlayed,
    is_dnf: row.isDnf,
  };
}

export function roundScoreRow(score: Score, identities: IdentityMap): CsvRow {
  return {
    match_id: score.matchId,
    round: score.round,
    player_username: usernameOf(identities, score.playerId),
    score: score.value,
    wrong_show: score.wrongShow === true,
    entered_at: isoOf(score.enteredAt),
  };
}

export function onlineDealRow(round: OnlineShowdownRound, identities: IdentityMap): CsvRow {
  const show = round.show;
  return {
    match_id: round.matchId,
    deal_number: round.dealNumber,
    round: round.round,
    outcome: round.outcome,
    decks: round.decks,
    joker_rank: round.jokerRank,
    first_open_card: round.firstOpenCard,
    first_player_username: usernameOf(identities, round.firstPlayerId),
    show_by_username: show ? usernameOf(identities, show.userId) : '',
    show_correct: show ? show.correct : '',
    show_margin: show ? show.margin : '',
    show_lap: show ? show.lap : '',
    laps: round.laps,
    moves_count: round.moveCount,
  };
}

function usernameAtSeat(round: OnlineShowdownRound, identities: IdentityMap, seat: number): string {
  const player = round.players.find((entry) => entry.seat === seat);
  return player ? usernameOf(identities, player.userId) : '';
}

export function onlineMoveRow(
  round: OnlineShowdownRound,
  move: string,
  moveIndex: number,
  identities: IdentityMap,
  regret?: number | null
): CsvRow {
  const parsed = parseMove(move);
  const row: CsvRow = {
    match_id: round.matchId,
    deal_number: round.dealNumber,
    move_index: moveIndex,
    seat_username: usernameAtSeat(round, identities, parsed.seat),
    put_down: parsed.down,
    pick: parsed.pick,
    got: parsed.got ?? '',
    penalty_target_username: parsed.penalty
      ? usernameAtSeat(round, identities, parsed.penalty.seat)
      : '',
    penalty_cards: parsed.penalty?.cards ?? '',
  };
  return regret === undefined ? row : { ...row, regret: decimalOrBlank(regret) };
}

export function moveQualityRow(
  matchId: string,
  quality: PlayerMoveQuality,
  identities: IdentityMap
): CsvRow {
  return {
    match_id: matchId,
    player_username: usernameOf(identities, quality.userId),
    rounds_won: quality.roundsWon,
    wrong_shows: quality.wrongShows,
    best_move_pct: decimalOrBlank(quality.bestMovePct),
    avg_regret: decimalOrBlank(quality.avgRegret),
    missed_wins: quality.missedWinningShows,
    luck: decimalOrBlank(quality.luck),
    ideal_wins: quality.idealShowWins,
  };
}

function overallStatsRow(source: StatsSource, now: Date): CsvRow {
  const streaks = source.streaks ?? emptyPlayerStreaks();
  return {
    game: ALL_GAMES_FILTER,
    rating: source.rating,
    peak_rating: source.peakRating,
    rated_matches: source.ratedMatches,
    matches: source.matchesPlayed,
    wins: source.matchWins,
    win_pct: decimalOrBlank(source.winPct),
    rounds: source.gamesPlayed,
    game_wins: source.gamesWon,
    current_game_streak: streaks.currentGameStreak,
    current_match_streak: streaks.currentMatchStreak,
    current_day_streak: liveDayStreak(streaks.currentDayStreak, streaks.lastActiveDay, dayKey(now)),
    milestones_unlocked: (source.milestones ?? []).length,
    rating_uncertainty: displayUncertainty(source.sigma),
    rated_rounds: source.ratedRounds ?? 0,
  };
}

function gameStatsRow(gameKey: string, rating: GameRating): CsvRow {
  const record = rating.record ?? emptyFormatRecord();
  return {
    game: gameKey,
    rating: rating.rating,
    peak_rating: rating.peakRating,
    rated_matches: rating.ratedMatches,
    matches: record.matchesPlayed,
    wins: record.matchWins,
    win_pct: decimalOrBlank(winRate(record.gamesWon, record.gamesPlayed)),
    rounds: record.gamesPlayed,
    game_wins: record.gamesWon,
    rating_uncertainty: displayUncertainty(rating.sigma),
    rated_rounds: rating.ratedRounds ?? 0,
  };
}

export function playerStatsRows(
  stats: PlayerStats | null,
  gameFilter: string | string[],
  now: Date
): CsvRow[] {
  const filters = typeof gameFilter === 'string' ? [gameFilter] : gameFilter;
  const source: StatsSource = stats ?? ZERO_PLAYER_STATS;
  const overall = includesAllGames(filters) ? [overallStatsRow(source, now)] : [];
  const perGame = Object.entries(source.ratingsByGame ?? {})
    .filter(([gameKey]) => gameKeyMatchesAny(gameKey, filters))
    .map(([gameKey, rating]) => gameStatsRow(gameKey, rating));
  return [...overall, ...perGame];
}

export function milestoneRows(achieved: AchievedMilestoneDoc[]): CsvRow[] {
  return achieved.flatMap((doc) => {
    const milestone = findMilestone(doc.id);
    if (!milestone) return [];
    return [
      {
        milestone_id: milestone.id,
        title: milestone.title,
        track: milestone.trackLabel,
        tier: milestone.tier,
        achieved_at: isoOf(doc.achievedAt),
      },
    ];
  });
}

export function recordRow(
  gameKey: string,
  kind: RecordKind,
  record: FastestRecord,
  identities: IdentityMap
): CsvRow {
  return {
    game: gameKey,
    kind,
    threshold: record.threshold,
    holder_username: usernameOf(identities, record.holder.playerId),
    count: record.holder.count,
    achieved_at: isoOf(record.holder.at),
    match_id: record.holder.matchId,
  };
}
