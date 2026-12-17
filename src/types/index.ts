import type { GameType } from '@/lib/games/catalog';
import type { PlayMode } from '@/lib/games/playMode';

export type { GameType, PlayMode };
export type {
  OnlinePhase,
  OnlineSeatView,
  OnlineShowdownView,
  OnlineTableView,
  PickSource,
  PublicTableEvent,
  ShowdownReveal,
  ShowdownRevealInsight,
} from '@/lib/domain/onlineShowdown';

export interface OnlineRoundHistoryPlayer {
  userId: string;
  seat: number;
  initialHand: string;
  lapTotals: number[];
  calledShow: boolean;
  score: number | null;
}

export interface OnlineRoundHistory {
  dealNumber: number;
  round: number;
  outcome: 'show' | 'cancelled';
  deckOrder: string;
  jokerRank: string;
  firstOpenCard: string;
  players: OnlineRoundHistoryPlayer[];
  show: { userId: string; correct: boolean } | null;
  moves?: string[];
}

export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  isAdmin?: boolean;
  phone?: string;
  dob?: string;
  /** Cloudinary `secure_url`, including its cache-busting version segment. */
  profilePicUrl?: string | null;
}

export interface Match {
  id: string;
  name: string;
  creatorId: string;
  creatorRole: 'score-only' | 'score-and-play';
  rankPreference: 'highest-first' | 'lowest-first';
  /**
   * Absent on matches created before the field existed. Resolve it with
   * toGameType() / gameDisplayName() from lib/games/catalog.ts rather than
   * reading it raw.
   */
  gameType?: GameType;
  /** Free-text game name, present only when gameType is 'other'. */
  gameLabel?: string | null;
  targetRounds?: number | null;
  playMode?: PlayMode;
  deckCount?: number;
  spectatorsSeeHands?: boolean;
  status: 'active' | 'ended';
  tiebreakers: string[];
  roster: RosterEntry[];
  /**
   * Players the creator has invited who have not answered yet. They are not on
   * the roster and cannot be scored — only GET /api/matches/[id] returns this.
   */
  pendingInvites?: PendingInvite[];
  roundsPlayed: number;
  version: number;
  createdAt: string;
  endedAt: string | null;
}

/** An outstanding invitation, as seen from inside the match. */
export interface PendingInvite {
  inviteId: string;
  userId: string;
  userName: string;
  username: string;
  profilePicUrl: string | null;
  invitedAt: string;
}

/** An outstanding invitation, as seen by the person invited. */
export interface MatchInvite {
  id: string;
  matchId: string;
  matchName: string;
  matchStatus: 'active' | 'ended';
  roundsPlayed: number;
  playerCount: number;
  invitedBy: string;
  invitedByName: string;
  invitedByUsername: string;
  invitedByProfilePicUrl: string | null;
  createdAt: string;
}

/**
 * Shape returned by GET /api/matches. The list endpoint returns flat match
 * summaries — it does not compute scores or a leaderboard, so it is not a
 * MatchState (which is what GET /api/matches/[id] returns).
 */
export interface MatchSummary {
  id: string;
  name: string;
  creatorId: string;
  status: 'active' | 'ended';
  roundsPlayed: number;
  roster: RosterEntry[];
  version: number;
  createdAt: string;
  endedAt: string | null;
  gameType?: GameType;
  gameLabel?: string | null;
  leader: MatchLeader | null;
}

export interface FeedStanding {
  playerId: string;
  name: string;
  username: string;
  profilePicUrl: string | null;
  position: number;
  total: number;
}

export interface FriendMatchCard {
  id: string;
  name: string;
  gameName: string;
  status: 'active' | 'ended';
  roundsPlayed: number;
  createdAt: string;
  endedAt: string | null;
  friendNames: string[];
  playerCount: number;
  standings: FeedStanding[];
}

export interface MatchLeader {
  playerId: string;
  name: string;
  total: number;
  isTied: boolean;
}

export interface PodiumCounts {
  first: number;
  second: number;
  third: number;
}

export interface FormatRecordSummary {
  matchesPlayed: number;
  matchWins: number;
  gamesWon: number;
  gamesPlayed: number;
}

export interface GameRatingSummary {
  key: string;
  name: string;
  rating: number;
  ratingUncertainty: number;
  peakRating: number;
  ratedMatches: number;
  ratedRounds: number;
  record: FormatRecordSummary;
  globalRank?: number | null;
}

export interface RatedGame {
  key: string;
  name: string;
}

export interface PlayerWinChance {
  playerId: string;
  winProbability: number;
  expectedTotal: number;
}

export interface WinForecast {
  targetRounds: number;
  gamesPlayed: number;
  targetGames: number;
  remainingGames: number;
  players: PlayerWinChance[];
}

export interface PlayedGame extends RatedGame {
  rankPreference: 'highest-first' | 'lowest-first';
}

export interface PlayerStatsSummary {
  rating: number;
  ratingUncertainty: number;
  peakRating: number;
  ratedMatches: number;
  ratedRounds: number;
  ratingsByGame: GameRatingSummary[];
  matchesPlayed: number;
  matchWins: number;
  podiums: PodiumCounts;
  gamesWon: number;
  gamesPlayed: number;
  winPct: number;
  averageRank: number;
  globalRank: number | null;
  streaks: PlayerStreaksSummary;
  milestones: Array<{ id: string; achievedAt: string }>;
}

export interface RatingHistoryEntry {
  matchId: string;
  matchName: string;
  round: number;
  endedAt: string;
  rating: number;
  delta: number;
}

export interface PlayerStreaksSummary {
  longestGameStreak: number;
  currentGameStreak: number;
  gameStreakCounts: { 3: number; 4: number; 5: number; 6: number };
  longestMatchStreak: number;
  currentMatchStreak: number;
  longestDayStreak: number;
  currentDayStreak: number;
}

export interface MilestoneFriendHolder {
  userId: string;
  name: string;
  username: string;
  profilePicUrl: string | null;
  achievedAt: string;
}

export type RecordKind = 'matchWins' | 'gameWins';

export interface RecordHolder {
  userId: string;
  name: string;
  username: string;
  profilePicUrl: string | null;
  count: number;
  at: string;
}

export interface FastestRecordView {
  kind: RecordKind;
  threshold: number;
  holder: RecordHolder;
  subjectReached: { count: number; at: string } | null;
}

export interface RecordProgressView {
  wins: number;
  played: number;
}

export interface RecordSubject {
  userId: string;
  name: string;
  isViewer: boolean;
}

export interface FastestRecordsResponse {
  matchWins: FastestRecordView[];
  gameWins: FastestRecordView[];
  subject: RecordSubject;
  subjectProgress: Record<RecordKind, RecordProgressView | null>;
  games: RatedGame[];
}

export interface RecordChanceView {
  kind: RecordKind;
  threshold: number;
  playerId: string;
  playerName: string;
  winsNeeded: number;
  withinGames: number | null;
  newCount: number;
  record: RecordHolder | null;
}

export interface RecordSetView {
  kind: RecordKind;
  threshold: number;
  holder: RecordHolder;
  previous: RecordHolder | null;
}

export interface RecordCelebration {
  kind: RecordKind;
  threshold: number;
  count: number;
  previous: { name: string; count: number } | null;
}

interface CelebrationBase {
  id: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export type MatchCelebration =
  | (CelebrationBase & { type: 'milestone'; milestoneId: string })
  | (CelebrationBase & { type: 'record'; record: RecordCelebration });

export type LeaderboardScope = 'friends' | 'global';
export type LeaderboardMetric = 'rating' | 'winPct' | 'gameWinPct' | 'matchWins' | 'gamesWon';

export interface LeaderboardRow {
  rank: number | null;
  shortfallToRank: number;
  userId: string;
  name: string;
  username: string;
  profilePicUrl: string | null;
  rating: number;
  ratingUncertainty: number;
  matchWinRate: number;
  matchWins: number;
  gameWinRate: number;
  podiums: PodiumCounts;
  gamesWon: number;
  gamesPlayed: number;
  matchesPlayed: number;
  currentGameStreak: number;
  currentMatchStreak: number;
  isSelf: boolean;
}

export interface RosterEntry {
  userId: string;
  /**
   * Display name, not the handle — denormalised onto the match document at join
   * time. Do not build /profile/[username] links from this; use `username`.
   */
  userName: string;
  /**
   * Optional because only GET /api/matches/[id] joins the users collection to
   * supply it. The list endpoint returns rosters without these two fields.
   */
  username?: string;
  profilePicUrl?: string | null;
  joinedAtRound: number;
  status: 'active' | 'dnf';
  dnfAfterRound: number | null;
  order: number;
}

/**
 * Everything needed to render a player's identity: their face, their display
 * name, and the handle to link to. Built once per match page from the joined
 * roster and looked up by userId — which is what leaderboard entries, scoreboard
 * rows and podium places all use as their `playerId`.
 */
export interface PlayerIdentity {
  name: string;
  username: string;
  profilePicUrl: string | null;
}

export type PlayersById = Record<string, PlayerIdentity>;

export interface Score {
  id: string;
  matchId: string;
  round: number;
  playerId: string;
  value: number;
  enteredAt: string;
}

export interface LeaderboardEntry {
  position: number;
  playerId: string;
  name: string;
  total: number;
  average: number;
  stdDev: number;
  roundsPlayed: number;
  gapToLeader: number;
  gapToAhead: number | null;
  isDnf: boolean;
  isSharedPosition: boolean;
  isLast: boolean;
  /** Rounds this player won outright. Populated by computeMatchLeaderboard. */
  gamesWon: number;
}

export interface MatchState {
  match: Match;
  roster: RosterEntry[];
  scores: Score[];
  leaderboard: LeaderboardEntry[];
  version: number;
}

export interface AuthState {
  user: User | null;
  isLoading: boolean;
  error: string | null;
}

export type NotificationType =
  | 'friend-request'
  | 'friend-accepted'
  | 'join-request'
  | 'join-approved'
  | 'join-declined'
  | 'added-to-match'
  | 'match-ended'
  | 'match-invite'
  | 'match-invite-accepted'
  | 'match-invite-declined'
  | 'round-scored'
  | 'match-won'
  | 'milestone'
  | 'record-set'
  | 'game-time'
  | 'avatar-removed'
  | 'announcement';

export interface Notification {
  id: string;
  type: NotificationType;
  payload: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export interface Friend {
  id: string;
  username: string;
  name: string;
  email: string;
  profilePicUrl?: string | null;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUserName: string;
  fromUsername: string;
  createdAt: string;
}

export interface UserStats {
  totalMatches: number;
  wins: number;
  avgScore: number;
  bestScore: number;
  worstScore: number;
  totalScore: number;
}

export interface ApiTokenSummary {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface CreatedApiToken extends ApiTokenSummary {
  token: string;
}
