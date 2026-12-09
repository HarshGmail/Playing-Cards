import { describe, expect, it } from 'vitest';
import { registeredLiveGameKeys } from '@/lib/live/gameKeys';
import { isOnlinePlay, liveOptionsForGame, supportsOnlinePlay } from './playMode';

describe('supportsOnlinePlay', () => {
  it('offers online play for games with a registered engine', () => {
    expect(supportsOnlinePlay('other', 'Least Showdown')).toBe(true);
    expect(supportsOnlinePlay('least-count')).toBe(true);
  });

  it('does not offer online play for games without an engine yet', () => {
    expect(supportsOnlinePlay('other', "Liar's UNO")).toBe(false);
    expect(supportsOnlinePlay('other', 'Exploding Kittens')).toBe(false);
  });

  it('offers online play for classic UNO', () => {
    expect(supportsOnlinePlay('other', 'Uno')).toBe(true);
  });

  it('offers online play for UNO Flip', () => {
    expect(supportsOnlinePlay('other', 'UNO Flip')).toBe(true);
  });

  it('lists every registered key', () => {
    expect(registeredLiveGameKeys()).toContain('least-showdown');
    expect(registeredLiveGameKeys()).toContain('least-count');
    expect(registeredLiveGameKeys()).toContain('uno');
    expect(registeredLiveGameKeys()).toContain('uno-flip');
  });
});

describe('isOnlinePlay', () => {
  it('requires both the online mode and a game that supports it', () => {
    expect(isOnlinePlay({ gameType: 'other', gameLabel: 'Least Showdown', playMode: 'online' })).toBe(
      true
    );
    expect(isOnlinePlay({ gameType: 'other', gameLabel: "Liar's UNO", playMode: 'online' })).toBe(false);
    expect(isOnlinePlay({ gameType: 'other', gameLabel: 'Uno', playMode: 'online' })).toBe(true);
    expect(isOnlinePlay({ gameType: 'other', gameLabel: 'Least Showdown', playMode: 'track' })).toBe(
      false
    );
  });
});

describe('liveOptionsForGame', () => {
  it('takes the per-game options from the engine', () => {
    expect(liveOptionsForGame('other', 'Least Showdown')).toEqual(['deckCount']);
  });

  it('offers no live options for games without an engine', () => {
    expect(liveOptionsForGame('other', 'Exploding Kittens')).toEqual([]);
  });
});
