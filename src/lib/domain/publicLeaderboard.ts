import type { LeaderboardRow } from '@/types';

export const PUBLIC_LEADERBOARD_LIMIT = 50;
export const PUBLIC_LEADERBOARD_REVALIDATE_SECONDS = 60;
export const PUBLIC_LEADERBOARD_CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=300';

export interface PublicLeaderboardRow {
  rank: number;
  name: string;
  username: string;
  profilePicUrl: string | null;
  rating: number;
  ratingUncertainty: number;
  gamesPlayed: number;
}

export function toPublicLeaderboardRow(rank: number, row: LeaderboardRow): PublicLeaderboardRow {
  return {
    rank,
    name: row.name,
    username: row.username,
    profilePicUrl: row.profilePicUrl,
    rating: row.rating,
    ratingUncertainty: row.ratingUncertainty,
    gamesPlayed: row.gamesPlayed,
  };
}

export function publicRankedRows(rows: LeaderboardRow[]): PublicLeaderboardRow[] {
  return rows.flatMap((row) => (row.rank === null ? [] : [toPublicLeaderboardRow(row.rank, row)]));
}

export const LANDING_LEADERBOARD_VISIBLE_ROWS = 10;

export function landingVisibleLeaderboardRows(rows: PublicLeaderboardRow[]): PublicLeaderboardRow[] {
  return rows.slice(0, LANDING_LEADERBOARD_VISIBLE_ROWS);
}
