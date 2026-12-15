import { describe, it, expect } from 'vitest';
import { isLiveRoundInProgress, playModeSwitchRefusal, type PlayModeSwitch } from './playModeSwitch';

const ALLOWED: PlayModeSwitch = {
  isCreator: true,
  matchActive: true,
  gameSupportsOnline: true,
  currentlyOnline: false,
  target: 'online',
  liveRoundInProgress: false,
};

describe('playModeSwitchRefusal', () => {
  it('allows the creator to switch an active match to online', () => {
    expect(playModeSwitchRefusal(ALLOWED)).toBeNull();
  });

  it('allows switching to score only when no live round is in progress', () => {
    expect(playModeSwitchRefusal({ ...ALLOWED, currentlyOnline: true, target: 'track' })).toBeNull();
  });

  it('refuses anyone but the creator with the usual forbidden error', () => {
    expect(playModeSwitchRefusal({ ...ALLOWED, isCreator: false })).toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  });

  it('refuses an ended match', () => {
    expect(playModeSwitchRefusal({ ...ALLOWED, matchActive: false })).toMatchObject({
      status: 409,
      code: 'MATCH_ENDED',
    });
  });

  it('refuses online play for a game that does not support it', () => {
    expect(playModeSwitchRefusal({ ...ALLOWED, gameSupportsOnline: false })).toMatchObject({
      status: 409,
      code: 'GAME_NOT_ONLINE',
    });
  });

  it('refuses going to score only while a live round is in progress', () => {
    expect(
      playModeSwitchRefusal({ ...ALLOWED, currentlyOnline: true, target: 'track', liveRoundInProgress: true })
    ).toMatchObject({ status: 409, code: 'ROUND_IN_PROGRESS' });
  });

  it('does not refuse going online while a live round is marked in progress', () => {
    expect(playModeSwitchRefusal({ ...ALLOWED, liveRoundInProgress: true })).toBeNull();
  });

  it('checks the creator before the other rules', () => {
    expect(
      playModeSwitchRefusal({ ...ALLOWED, isCreator: false, matchActive: false, gameSupportsOnline: false })
    ).toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('isLiveRoundInProgress', () => {
  it('is false with no table', () => {
    expect(isLiveRoundInProgress(null)).toBe(false);
    expect(isLiveRoundInProgress({ table: null, roundRecorded: false })).toBe(false);
  });

  it('is true for a table that is being played', () => {
    expect(isLiveRoundInProgress({ table: { phase: 'playing' }, roundRecorded: false })).toBe(true);
  });

  it('is true for a revealed round that is not recorded yet', () => {
    expect(isLiveRoundInProgress({ table: { phase: 'revealed' }, roundRecorded: false })).toBe(true);
  });

  it('is false for a revealed round that is already recorded', () => {
    expect(isLiveRoundInProgress({ table: { phase: 'revealed' }, roundRecorded: true })).toBe(false);
  });
});
