export const authKeys = {
  all: ['auth'] as const,
  me: () => [...authKeys.all, 'me'] as const,
};

export const matchKeys = {
  all: ['matches'] as const,
  list: () => [...matchKeys.all, 'list'] as const,
  live: () => [...matchKeys.list(), 'live'] as const,
  friendsFeed: () => [...matchKeys.all, 'friends-feed'] as const,
  detail: (id: string) => [...matchKeys.all, id] as const,
  state: (id: string) => [...matchKeys.all, id, 'state'] as const,
  rounds: (id: string) => [...matchKeys.all, id, 'rounds'] as const,
  joinRequests: (id: string) => [...matchKeys.all, id, 'join-requests'] as const,
  submitRound: (id: string) => [...matchKeys.all, id, 'submit-round'] as const,
  forecast: (id: string, version: number) => [...matchKeys.all, id, 'forecast', version] as const,
  online: (id: string) => [...matchKeys.all, id, 'online'] as const,
  onlineAction: (id: string) => [...matchKeys.all, id, 'online-action'] as const,
  onlineRounds: (id: string) => [...matchKeys.all, id, 'online-rounds'] as const,
  liveTable: (id: string) => [...matchKeys.all, id, 'live-table'] as const,
  liveTableAction: (id: string) => [...matchKeys.all, id, 'live-table-action'] as const,
};

export const gameKeys = {
  all: ['games'] as const,
  played: () => [...gameKeys.all, 'played'] as const,
};

export const matchInviteKeys = {
  all: ['match-invites'] as const,
  list: () => [...matchInviteKeys.all, 'list'] as const,
};

export const notificationKeys = {
  all: ['notifications'] as const,
  list: () => [...notificationKeys.all, 'list'] as const,
};

export const friendKeys = {
  all: ['friends'] as const,
  list: () => [...friendKeys.all, 'list'] as const,
  requests: () => [...friendKeys.all, 'requests'] as const,
};

export const userKeys = {
  all: ['users'] as const,
  me: () => [...userKeys.all, 'me'] as const,
  detail: (username: string) => [...userKeys.all, username] as const,
  stats: (username: string) => [...userKeys.all, username, 'stats'] as const,
  ratingHistory: (username: string, game: string) =>
    [...userKeys.all, username, 'rating-history', game] as const,
  search: (term: string) => [...userKeys.all, 'search', term] as const,
};

export const leaderboardKeys = {
  all: ['leaderboard'] as const,
  list: (scope: string, metric: string, game: string) =>
    [...leaderboardKeys.all, scope, metric, game] as const,
};

export const publicLeaderboardKeys = {
  all: ['public-leaderboard'] as const,
  game: (gameKey: string) => [...publicLeaderboardKeys.all, gameKey] as const,
};

export const publicStatsKeys = {
  all: ['public-stats'] as const,
  summary: () => [...publicStatsKeys.all, 'summary'] as const,
};

export const milestoneKeys = {
  all: ['milestones'] as const,
  friendHolders: () => [...milestoneKeys.all, 'friend-holders'] as const,
};

export const recordKeys = {
  all: ['records'] as const,
  fastest: (game: string, scope: string, subject: string) =>
    [...recordKeys.all, 'fastest', game, scope, subject] as const,
  matchRecordsPrefix: (matchId: string) => [...recordKeys.all, 'match', matchId] as const,
  matchRecords: (matchId: string, roundsPlayed: number, status: string) =>
    [...recordKeys.matchRecordsPrefix(matchId), roundsPlayed, status] as const,
  celebrations: (matchId: string) => [...recordKeys.all, 'celebrations', matchId] as const,
};

export const apiTokenKeys = {
  all: ['api-tokens'] as const,
  list: () => [...apiTokenKeys.all, 'list'] as const,
};

export const joinKeys = {
  all: ['join'] as const,
  validate: (code: string) => [...joinKeys.all, 'validate', code] as const,
  confirm: (code: string) => [...joinKeys.all, 'confirm', code] as const,
};
