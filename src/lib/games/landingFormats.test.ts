import { describe, it, expect, vi } from 'vitest';
import { landingFormats } from './landingFormats';
import { supportsOnlinePlay } from './playMode';

describe('landingFormats', () => {
  it('lists Least Count first and then every named variant, without the free-text Other game', () => {
    expect(landingFormats().map((format) => format.label)).toEqual([
      'Least Count',
      'Least Showdown',
      'UNO',
      "Liar's UNO",
      'UNO No Mercy',
      'UNO Flip',
    ]);
  });

  it('gives every format a rules page', () => {
    expect(landingFormats().every((format) => format.rulesPath !== null)).toBe(true);
  });

  it('marks a format online exactly when the create flow would allow online play', () => {
    const formats = landingFormats();
    const expected = [
      supportsOnlinePlay('least-count'),
      supportsOnlinePlay('other', 'Least Showdown'),
      supportsOnlinePlay('other', 'UNO'),
      supportsOnlinePlay('other', "Liar's UNO"),
      supportsOnlinePlay('other', 'UNO No Mercy'),
      supportsOnlinePlay('other', 'UNO Flip'),
    ];
    expect(formats.map((format) => format.online)).toEqual(expected);
  });

  it('asks the online check with the same game type and label the create flow stores', () => {
    const canPlayOnline = vi.fn(() => false);
    landingFormats(canPlayOnline);
    expect(canPlayOnline).toHaveBeenCalledWith('least-count');
    expect(canPlayOnline).toHaveBeenCalledWith('other', 'Least Showdown');
  });

  it('follows the online check, so a format without a live game shows no badge', () => {
    const offlineUnoFlip = (gameType: Parameters<typeof supportsOnlinePlay>[0], gameLabel?: string | null) =>
      gameLabel !== 'UNO Flip' && supportsOnlinePlay(gameType, gameLabel);
    const flip = landingFormats(offlineUnoFlip).find((format) => format.label === 'UNO Flip');
    expect(flip?.online).toBe(false);
    expect(landingFormats(offlineUnoFlip).find((format) => format.label === 'UNO')?.online).toBe(true);
  });
});
