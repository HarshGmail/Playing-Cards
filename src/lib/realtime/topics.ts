import type { QueryKey } from '@tanstack/react-query';
import { matchInviteKeys, matchKeys, notificationKeys, recordKeys } from '@/lib/queries/keys';
import type { MatchTopic, ServerFrame, UserTopic } from './protocol';

export interface QueryInvalidation {
  queryKey: QueryKey;
  exact?: boolean;
}

const MATCH_TOPIC_INVALIDATIONS: Record<MatchTopic, (matchId: string) => QueryInvalidation[]> = {
  match: (matchId) => [
    { queryKey: matchKeys.detail(matchId), exact: true },
    { queryKey: matchKeys.list() },
  ],
  rounds: (matchId) => [
    { queryKey: matchKeys.detail(matchId), exact: true },
    { queryKey: matchKeys.state(matchId), exact: true },
    { queryKey: matchKeys.rounds(matchId), exact: true },
    { queryKey: recordKeys.matchRecordsPrefix(matchId) },
    { queryKey: recordKeys.celebrations(matchId), exact: true },
  ],
  live: (matchId) => [{ queryKey: matchKeys.liveTable(matchId), exact: true }],
  online: (matchId) => [
    { queryKey: matchKeys.online(matchId), exact: true },
    { queryKey: matchKeys.onlineRounds(matchId), exact: true },
  ],
  roster: (matchId) => [
    { queryKey: matchKeys.detail(matchId), exact: true },
    { queryKey: matchKeys.state(matchId), exact: true },
    { queryKey: matchKeys.joinRequests(matchId), exact: true },
  ],
  records: (matchId) => [
    { queryKey: recordKeys.matchRecordsPrefix(matchId) },
    { queryKey: recordKeys.celebrations(matchId), exact: true },
  ],
};

const USER_TOPIC_INVALIDATIONS: Record<UserTopic, QueryInvalidation[]> = {
  notifications: [{ queryKey: notificationKeys.all }],
  invites: [{ queryKey: matchInviteKeys.all }],
};

export function invalidationsForMatchTopics(
  matchId: string,
  topics: readonly MatchTopic[]
): QueryInvalidation[] {
  return topics.flatMap((topic) => MATCH_TOPIC_INVALIDATIONS[topic](matchId));
}

export function invalidationsForUserTopics(topics: readonly UserTopic[]): QueryInvalidation[] {
  return topics.flatMap((topic) => USER_TOPIC_INVALIDATIONS[topic]);
}

export function invalidationsForServerFrame(frame: ServerFrame): QueryInvalidation[] {
  return 'matchId' in frame
    ? invalidationsForMatchTopics(frame.matchId, frame.topics)
    : invalidationsForUserTopics(frame.topics);
}
