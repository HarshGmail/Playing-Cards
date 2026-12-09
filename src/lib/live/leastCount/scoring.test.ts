import { describe, expect, it } from 'vitest';
import type { Rank } from '@/lib/cards/card';
import { startLeastCountRound } from './deal';
import { shoeFor } from './rules';
import { buildReveal } from './scoring';
import type { LeastCountTable } from './table';

function tableWith(
  hands: Record<string, string[]>,
  options: { laidRuns?: Record<string, string[]>; tipluRank?: Rank } = {}
): LeastCountTable {
  const seats = Object.keys(hands);
  const base = startLeastCountRound({
    round: 1,
    dealNumber: 1,
    decks: 2,
    seats,
    randomBelow: () => 0,
    deckOrder: shoeFor(),
  });
  return { ...base, hands, laidRuns: options.laidRuns ?? {}, tipluRank: options.tipluRank ?? 'T' };
}

function scoreOf(table: LeastCountTable, playerId: string, showerId: string): number {
  const line = buildReveal(table, showerId).lines.find((entry) => entry.playerId === playerId);
  if (!line) throw new Error(`no line for ${playerId}`);
  return line.score;
}

const LAID_RUN = ['AD.0', '2D.0', '3D.0', '4D.0'];

describe('scoring a player who laid a pure sequence', () => {
  it('counts only the cards outside valid groups', () => {
    const hand = ['9S.0', '9D.0', '9C.0', 'JC.0', 'QC.0', 'KC.0', '5H.0', '6H.0', '5D.0'];
    const table = tableWith(
      {
        bob: ['TS.0', '2S.0', '3S.0', '4S.0', '9H.0', '9C.1', '9D.1', 'JD.0', 'QD.0'],
        alice: hand,
      },
      { laidRuns: { alice: LAID_RUN } }
    );
    expect(scoreOf(table, 'alice', 'bob')).toBe(5 + 6 + 5);
  });

  it('reads a run the way that leaves the least loose: 4-5-6 of spades over 3-4-5', () => {
    const hand = ['3S.0', '4S.0', '5S.0', '6S.0', '9H.0', '9C.0', '9D.0', 'KS.0', '2D.1'];
    const table = tableWith(
      {
        bob: ['TS.0', '2S.1', '3S.1', '4S.1', '9H.1', '9C.1', '9D.1', 'JD.0', 'QD.0'],
        alice: hand,
      },
      { laidRuns: { alice: LAID_RUN } }
    );
    expect(scoreOf(table, 'alice', 'bob')).toBe(3 + 10 + 2);
  });

  it('scores a loose wild at its face value', () => {
    const hand = ['9S.0', '9D.0', '9C.0', 'JC.0', 'QC.0', 'KC.0', '7H.0', '6H.0', '5D.0'];
    const table = tableWith(
      {
        bob: ['TS.0', '2S.1', '3S.1', '4S.1', '9H.1', '9C.1', '9D.1', 'JD.0', 'QD.0'],
        alice: hand,
      },
      { laidRuns: { alice: LAID_RUN }, tipluRank: '7' }
    );
    expect(scoreOf(table, 'alice', 'bob')).toBe(7 + 6 + 5);
  });
});

describe('scoring a player who never laid a pure sequence', () => {
  it('scores the full face value of all thirteen cards, with no credit for valid groups', () => {
    const hand = [
      'QS.0',
      'KS.0',
      'AS.0',
      '3S.0',
      '4S.0',
      '6C.0',
      '7C.0',
      '8C.0',
      '2H.0',
      '2H.1',
      '7D.0',
      '5D.0',
      '8D.0',
    ];
    const table = tableWith({
      bob: ['TS.0', '2S.1', '3S.1', '4S.1', '9H.1', '9C.1', '9D.1', 'JD.0', 'QD.0'],
      alice: hand,
    });
    expect(scoreOf(table, 'alice', 'bob')).toBe(82);
  });
});

describe('scoring the shower', () => {
  it('scores zero for a valid show and lists the three declared groups', () => {
    const table = tableWith({
      alice: ['2S.0', '3S.0', '4S.0', '9H.0', '9C.0', '9D.0', 'JD.0', 'QD.0', 'TS.0'],
      bob: [
        'AC.0',
        '8C.0',
        '5H.0',
        'KH.0',
        '2D.0',
        '7D.0',
        '3C.0',
        '6S.0',
        '9S.0',
        'QH.0',
        '4H.0',
        'JH.0',
        '8H.0',
      ],
    });
    const reveal = buildReveal(table, 'alice');
    const shower = reveal.lines.find((line) => line.playerId === 'alice');
    expect(shower?.score).toBe(0);
    expect(shower?.groups).toHaveLength(3);
    expect(shower?.loose).toEqual([]);
  });

  it('reveals the tiplu and its wild rank with the round', () => {
    const table = tableWith({
      alice: ['2S.0', '3S.0', '4S.0', '9H.0', '9C.0', '9D.0', 'JD.0', 'QD.0', 'TS.0'],
      bob: ['AC.0'],
    });
    expect(buildReveal(table, 'alice')).toMatchObject({
      showerId: 'alice',
      tipluCard: table.tiplu,
      wildRank: 'T',
    });
  });
});
