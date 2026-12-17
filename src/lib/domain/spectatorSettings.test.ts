import { describe, expect, it } from 'vitest';
import {
  showsSpectatorsSeeHandsBadge,
  showsSpectatorsSeeHandsToggle,
  type SpectatorSettingsGame,
} from './spectatorSettings';

const ONLINE_LEAST_SHOWDOWN: SpectatorSettingsGame = {
  gameType: 'other',
  gameLabel: 'Least Showdown',
  playMode: 'online',
};
const TRACKED_LEAST_SHOWDOWN: SpectatorSettingsGame = {
  ...ONLINE_LEAST_SHOWDOWN,
  playMode: 'track',
};
const ONLINE_LEAST_COUNT: SpectatorSettingsGame = {
  gameType: 'least-count',
  gameLabel: null,
  playMode: 'online',
};

describe('showsSpectatorsSeeHandsToggle', () => {
  it('shows to the creator of an online Least Showdown match', () => {
    expect(showsSpectatorsSeeHandsToggle({ ...ONLINE_LEAST_SHOWDOWN, isCreator: true })).toBe(true);
  });

  it('hides from anyone who is not the creator', () => {
    expect(showsSpectatorsSeeHandsToggle({ ...ONLINE_LEAST_SHOWDOWN, isCreator: false })).toBe(
      false
    );
  });

  it('hides when the match is not played online', () => {
    expect(showsSpectatorsSeeHandsToggle({ ...TRACKED_LEAST_SHOWDOWN, isCreator: true })).toBe(
      false
    );
  });

  it('hides for games other than Least Showdown', () => {
    expect(showsSpectatorsSeeHandsToggle({ ...ONLINE_LEAST_COUNT, isCreator: true })).toBe(false);
  });
});

describe('showsSpectatorsSeeHandsBadge', () => {
  it('shows to every viewer when the flag is on for an online Least Showdown match', () => {
    expect(
      showsSpectatorsSeeHandsBadge({ ...ONLINE_LEAST_SHOWDOWN, spectatorsSeeHands: true })
    ).toBe(true);
  });

  it('hides when the flag is off or unset', () => {
    expect(
      showsSpectatorsSeeHandsBadge({ ...ONLINE_LEAST_SHOWDOWN, spectatorsSeeHands: false })
    ).toBe(false);
    expect(
      showsSpectatorsSeeHandsBadge({ ...ONLINE_LEAST_SHOWDOWN, spectatorsSeeHands: undefined })
    ).toBe(false);
  });

  it('hides for a tracked match or another game even when the flag is on', () => {
    expect(
      showsSpectatorsSeeHandsBadge({ ...TRACKED_LEAST_SHOWDOWN, spectatorsSeeHands: true })
    ).toBe(false);
    expect(showsSpectatorsSeeHandsBadge({ ...ONLINE_LEAST_COUNT, spectatorsSeeHands: true })).toBe(
      false
    );
  });
});
