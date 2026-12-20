import { describe, expect, it } from 'vitest';
import {
  MOVE_ANNOUNCEMENT_KEY,
  MOVE_ANNOUNCEMENT_LOOKUP,
  moveAnnouncementInputs,
  usersStillToNotify,
} from './announcement';

const NOTICE = {
  newHost: 'playing-cards.my-finances.site',
  newOrigin: 'https://playing-cards.my-finances.site',
  closesOnLabel: '21 December 2026',
};

describe('moveAnnouncementInputs', () => {
  it('builds one announcement per user with the move text and link', () => {
    expect(moveAnnouncementInputs(['u1'], NOTICE)).toEqual([
      {
        userId: 'u1',
        type: 'announcement',
        payload: {
          announcement: MOVE_ANNOUNCEMENT_KEY,
          title: "We've moved",
          body: 'Playing Cards now lives at playing-cards.my-finances.site. The old address closes on 21 December 2026.',
          url: 'https://playing-cards.my-finances.site/',
        },
      },
    ]);
  });

  it('returns nothing for an empty audience', () => {
    expect(moveAnnouncementInputs([], NOTICE)).toEqual([]);
  });
});

describe('usersStillToNotify', () => {
  it('skips users who already have the announcement', () => {
    expect(usersStillToNotify(['u1', 'u2', 'u3'], ['u2'])).toEqual(['u1', 'u3']);
  });

  it('returns everyone on a first run', () => {
    expect(usersStillToNotify(['u1', 'u2'], [])).toEqual(['u1', 'u2']);
  });

  it('returns nothing once everyone is notified', () => {
    expect(usersStillToNotify(['u1'], ['u1', 'u9'])).toEqual([]);
  });
});

describe('MOVE_ANNOUNCEMENT_LOOKUP', () => {
  it('finds announcements carrying the move key', () => {
    expect(MOVE_ANNOUNCEMENT_LOOKUP).toEqual({
      type: 'announcement',
      'payload.announcement': MOVE_ANNOUNCEMENT_KEY,
    });
  });
});
