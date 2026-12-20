import { describe, expect, it } from 'vitest';
import { matchInviteKeys, matchKeys, notificationKeys, recordKeys } from '@/lib/queries/keys';
import { MATCH_TOPICS } from './protocol';
import {
  invalidationsForMatchTopics,
  invalidationsForServerFrame,
  invalidationsForUserTopics,
} from './topics';

function keysOf(invalidations: { queryKey: unknown }[]): unknown[] {
  return invalidations.map((invalidation) => invalidation.queryKey);
}

describe('realtime topics to query invalidations', () => {
  it('maps the live topic to the live table only', () => {
    expect(invalidationsForMatchTopics('m1', ['live'])).toEqual([
      { queryKey: matchKeys.liveTable('m1'), exact: true },
    ]);
  });

  it('refreshes the match, its state, rounds and records on a rounds change', () => {
    const keys = keysOf(invalidationsForMatchTopics('m1', ['rounds']));
    expect(keys).toEqual(
      expect.arrayContaining([
        matchKeys.detail('m1'),
        matchKeys.state('m1'),
        matchKeys.rounds('m1'),
        recordKeys.matchRecordsPrefix('m1'),
      ])
    );
  });

  it('refreshes join requests on a roster change', () => {
    expect(keysOf(invalidationsForMatchTopics('m1', ['roster']))).toContainEqual(
      matchKeys.joinRequests('m1')
    );
  });

  it('refreshes the online table and its round history on an online change', () => {
    expect(keysOf(invalidationsForMatchTopics('m1', ['online']))).toEqual([
      matchKeys.online('m1'),
      matchKeys.onlineRounds('m1'),
    ]);
  });

  it('scopes every match invalidation to the match it was sent for', () => {
    const sharedMatchListKey = JSON.stringify(matchKeys.list());
    for (const topic of MATCH_TOPICS) {
      for (const key of keysOf(invalidationsForMatchTopics('m1', [topic]))) {
        const serialised = JSON.stringify(key);
        expect(serialised === sharedMatchListKey || serialised.includes('m1')).toBe(true);
      }
    }
  });

  it('maps every match topic to at least one query', () => {
    for (const topic of MATCH_TOPICS) {
      expect(invalidationsForMatchTopics('m1', [topic]).length).toBeGreaterThan(0);
    }
  });

  it('maps user topics to notifications and invites', () => {
    expect(keysOf(invalidationsForUserTopics(['notifications']))).toEqual([notificationKeys.all]);
    expect(keysOf(invalidationsForUserTopics(['invites']))).toEqual([matchInviteKeys.all]);
  });

  it('routes a match frame and a me frame to their own mappings', () => {
    expect(
      invalidationsForServerFrame({ type: 'changed', matchId: 'm1', topics: ['live'] })
    ).toEqual(invalidationsForMatchTopics('m1', ['live']));
    expect(
      invalidationsForServerFrame({ type: 'changed', channel: 'me', topics: ['invites'] })
    ).toEqual(invalidationsForUserTopics(['invites']));
  });
});
