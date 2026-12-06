import { describe, it, expect } from 'vitest';
import { formatNotification, formatRatingDelta } from './format';

describe('formatNotification', () => {
  it('formats an announcement from its own title, body and link', () => {
    expect(
      formatNotification({
        type: 'announcement',
        payload: { title: 'Least Count - 2 is now Least Showdown', body: 'Same game, new name.', url: '/profile' },
      })
    ).toEqual({ title: 'Least Count - 2 is now Least Showdown', body: 'Same game, new name.', url: '/profile' });
    expect(formatNotification({ type: 'announcement', payload: {} }).url).toBe('/notifications');
  });

  it('formats a milestone with its emoji and links to the profile milestones section', () => {
    const result = formatNotification({
      type: 'milestone',
      payload: { milestoneId: 'matchWins:1', title: 'First match win', emoji: '👑' },
    });
    expect(result).toEqual({
      title: 'Milestone unlocked',
      body: '👑 First match win',
      url: '/profile#milestones',
    });
  });

  it('formats a record set with the game, pace and the record it beat', () => {
    const result = formatNotification({
      type: 'record-set',
      payload: {
        matchId: 'm1',
        gameName: 'Least Showdown',
        kind: 'gameWins',
        threshold: 10,
        count: 18,
        previousName: 'Vinay',
        previousCount: 22,
      },
    });
    expect(result).toEqual({
      title: 'New record 🏆',
      body: "Fastest to 10 game wins in Least Showdown, in 18 games. Beat Vinay's 22",
      url: '/matches/m1',
    });
  });

  it('formats a first-ever record without a beaten holder', () => {
    const result = formatNotification({
      type: 'record-set',
      payload: { matchId: 'm1', gameName: 'UNO', kind: 'matchWins', threshold: 1, count: 1 },
    });
    expect(result.body).toBe('Fastest to 1 match win in UNO, in 1 match');
  });

  it('falls back to a generic record body when the payload is incomplete', () => {
    expect(formatNotification({ type: 'record-set', payload: {} }).body).toBe('You set a new fastest-to record');
  });

  it('falls back to a generic milestone body when the payload is incomplete', () => {
    const result = formatNotification({ type: 'milestone', payload: {} });
    expect(result.body).toBe('New milestone');
  });

  it('formats a match win with rating delta and a celebrate link', () => {
    const result = formatNotification({
      type: 'match-won',
      payload: { matchId: 'm1', matchName: 'Friday Night', ratingDelta: 12 },
    });
    expect(result.body).toBe('You won Friday Night! 🏆 +12 rating');
    expect(result.url).toBe('/matches/m1?celebrate=1');
  });

  it('links a friend request to the sender profile', () => {
    const result = formatNotification({
      type: 'friend-request',
      payload: { fromUserName: 'Asha Rao', fromUsername: 'asha' },
    });
    expect(result.body).toBe('Asha Rao sent you a friend request');
    expect(result.url).toBe('/profile/asha');
  });

  it('links an accepted request to the new friend profile', () => {
    const result = formatNotification({
      type: 'friend-accepted',
      payload: { toUserName: 'Ben', toUsername: 'ben' },
    });
    expect(result.body).toBe('Ben accepted your friend request');
    expect(result.url).toBe('/profile/ben');
  });

  it('falls back to your own profile when the handle is missing', () => {
    const result = formatNotification({ type: 'friend-accepted', payload: {} });
    expect(result.url).toBe('/profile');
  });

  it('names the game whose rating moved', () => {
    const result = formatNotification({
      type: 'match-won',
      payload: { matchId: 'm1', matchName: 'Kitten Night', gameName: 'Exploding Kittens', ratingDelta: 9 },
    });
    expect(result.body).toBe('You won Kitten Night! 🏆 +9 rating (Exploding Kittens)');
  });

  it('omits the rating when the delta is null', () => {
    const result = formatNotification({
      type: 'match-won',
      payload: { matchId: 'm1', matchName: 'Friday Night', ratingDelta: null },
    });
    expect(result.body).toBe('You won Friday Night! 🏆');
  });

  it('keeps the invite on the notifications page because the invitee cannot open the match', () => {
    const result = formatNotification({
      type: 'match-invite',
      payload: { matchId: 'm1', matchName: 'Friday Night', invitedByName: 'Asha' },
    });
    expect(result.body).toBe('Asha invited you to play Friday Night');
    expect(result.url).toBe('/notifications');
  });

  it('formats a scored round with the player score', () => {
    const result = formatNotification({
      type: 'round-scored',
      payload: {
        matchId: 'm1',
        matchName: 'Friday Night',
        round: 3,
        edited: false,
        scoredByName: 'Ravi',
        yourScore: 14,
      },
    });
    expect(result.title).toBe('Round 3 scored');
    expect(result.body).toBe('Ravi scored round 3 in Friday Night — you got 14');
    expect(result.url).toBe('/matches/m1');
  });

  it('marks corrected rounds and tolerates a missing score', () => {
    const result = formatNotification({
      type: 'round-scored',
      payload: { matchId: 'm1', matchName: 'Friday Night', round: 2, edited: true, yourScore: null },
    });
    expect(result.title).toBe('Round 2 corrected');
    expect(result.body).toBe('The scorer corrected round 2 in Friday Night');
  });

  it('describes spectators differently from players', () => {
    const spectator = formatNotification({
      type: 'added-to-match',
      payload: { matchId: 'm1', matchName: 'Friday Night', role: 'spectator', invitedByName: 'Asha' },
    });
    expect(spectator.body).toBe('Asha added you as a spectator of Friday Night');
  });

  it('names who added a player directly, and falls back when the name is unknown', () => {
    const named = formatNotification({
      type: 'added-to-match',
      payload: { matchId: 'm1', matchName: 'Friday Night', role: 'player', invitedByName: 'Harsh' },
    });
    expect(named.body).toBe('Harsh added you to Friday Night');
    expect(named.url).toBe('/matches/m1');

    const anonymous = formatNotification({
      type: 'added-to-match',
      payload: { matchId: 'm1', matchName: 'Friday Night', role: 'player' },
    });
    expect(anonymous.body).toBe('You were added to Friday Night');
  });

  it('tells a user their photo was removed and sends them to their profile to replace it', () => {
    expect(formatNotification({ type: 'avatar-removed', payload: {} })).toEqual({
      title: 'Profile photo removed',
      body: 'Your profile photo was removed for being inappropriate. You can upload a new one from your profile.',
      url: '/profile',
    });
  });

  it('falls back for unknown types', () => {
    expect(formatNotification({ type: 'something-new', payload: {} })).toEqual({
      title: 'Notification',
      body: 'New notification',
      url: '/notifications',
    });
  });
});

describe('formatRatingDelta', () => {
  it('signs positive deltas and rounds', () => {
    expect(formatRatingDelta(7.4)).toBe('+7 rating');
    expect(formatRatingDelta(-5)).toBe('-5 rating');
  });

  it('returns an empty string for non-numbers', () => {
    expect(formatRatingDelta(null)).toBe('');
    expect(formatRatingDelta(undefined)).toBe('');
  });
});
