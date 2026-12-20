import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  currentMoveNotice,
  destinationFor,
  formatClosingDate,
  moveNoticeFor,
  type MoveNoticeConfig,
} from './moveNotice';

const CONFIG: MoveNoticeConfig = {
  movedToUrl: 'https://playing-cards.my-finances.site',
  closesOn: '2026-12-21',
};
const OLD_HOST = 'playing-cards.vercel.app';
const NEW_HOST = 'playing-cards.my-finances.site';

describe('moveNoticeFor', () => {
  it('shows nothing when the destination is not configured', () => {
    expect(
      moveNoticeFor(
        { movedToUrl: undefined, closesOn: '2026-12-21' },
        new Date('2026-12-01T00:00:00Z'),
        OLD_HOST
      )
    ).toEqual({ kind: 'none' });
  });

  it('shows nothing when the closing date is not configured', () => {
    expect(
      moveNoticeFor(
        { movedToUrl: CONFIG.movedToUrl, closesOn: undefined },
        new Date('2026-12-01T00:00:00Z'),
        OLD_HOST
      )
    ).toEqual({ kind: 'none' });
  });

  it('shows nothing when the closing date is not an ISO date', () => {
    expect(
      moveNoticeFor(
        { ...CONFIG, closesOn: '21/12/2026' },
        new Date('2026-12-01T00:00:00Z'),
        OLD_HOST
      )
    ).toEqual({ kind: 'none' });
  });

  it('shows nothing when the destination is not a URL', () => {
    expect(
      moveNoticeFor(
        { ...CONFIG, movedToUrl: 'playing-cards' },
        new Date('2026-12-01T00:00:00Z'),
        OLD_HOST
      )
    ).toEqual({ kind: 'none' });
  });

  it('shows nothing on the new host itself', () => {
    expect(moveNoticeFor(CONFIG, new Date('2026-12-01T00:00:00Z'), NEW_HOST)).toEqual({
      kind: 'none',
    });
  });

  it('shows the banner before the closing day', () => {
    const notice = moveNoticeFor(CONFIG, new Date('2026-12-20T23:59:59Z'), OLD_HOST);
    expect(notice).toEqual({
      kind: 'banner',
      newHost: NEW_HOST,
      newOrigin: 'https://playing-cards.my-finances.site',
      closesOnLabel: '21 December 2026',
    });
  });

  it('switches to closed at 00:00 UTC on the closing day', () => {
    expect(moveNoticeFor(CONFIG, new Date('2026-12-21T00:00:00Z'), OLD_HOST).kind).toBe('closed');
  });

  it('stays closed after the closing day', () => {
    expect(moveNoticeFor(CONFIG, new Date('2027-03-01T12:00:00Z'), OLD_HOST).kind).toBe('closed');
  });

  it('shows the notice to requests without a host header', () => {
    expect(moveNoticeFor(CONFIG, new Date('2026-12-01T00:00:00Z'), null).kind).toBe('banner');
  });
});

describe('currentMoveNotice', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('reads both variables from the environment', () => {
    vi.stubEnv('NEXT_PUBLIC_MOVED_TO_URL', 'https://playing-cards.my-finances.site');
    vi.stubEnv('NEXT_PUBLIC_OLD_SITE_CLOSES_ON', '2026-12-21');
    expect(currentMoveNotice(OLD_HOST, new Date('2026-12-01T00:00:00Z')).kind).toBe('banner');
  });

  it('stays inert when the environment is empty', () => {
    vi.stubEnv('NEXT_PUBLIC_MOVED_TO_URL', '');
    vi.stubEnv('NEXT_PUBLIC_OLD_SITE_CLOSES_ON', '');
    expect(currentMoveNotice(OLD_HOST, new Date('2027-03-01T00:00:00Z'))).toEqual({ kind: 'none' });
  });
});

describe('destinationFor', () => {
  it('keeps the path and query on the new origin', () => {
    const notice = moveNoticeFor(CONFIG, new Date('2026-12-01T00:00:00Z'), OLD_HOST);
    if (notice.kind === 'none') throw new Error('expected a notice');
    expect(destinationFor(notice, '/matches/abc?tab=live')).toBe(
      'https://playing-cards.my-finances.site/matches/abc?tab=live'
    );
  });
});

describe('formatClosingDate', () => {
  it('formats the closing day in English, in UTC', () => {
    expect(formatClosingDate(new Date('2027-01-31T00:00:00Z'))).toBe('31 January 2027');
  });
});
