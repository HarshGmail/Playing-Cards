import { describe, expect, it } from 'vitest';
import { buildShoe } from '@/lib/cards/showdownCards';
import { startRound, type PickSource, type ShowdownTable } from '@/lib/domain/onlineShowdown';
import { leastShowdownCandidates } from './candidates';

const ALICE = 'alice';
const BOB = 'bob';
const RUN = ['8S.0', '9S.0', 'TS.0'];

function tableWithOpenCard(openCard: string): ShowdownTable {
  const table = startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats: [ALICE, BOB],
    shuffledDeck: buildShoe(1),
  });
  return {
    ...table,
    hands: { [ALICE]: [...RUN, '2D.0'], [BOB]: ['3C.0'] },
    openPile: [openCard],
    topSet: [openCard],
  };
}

function picksForRun(openCard: string): (PickSource | null)[] {
  return leastShowdownCandidates(tableWithOpenCard(openCard), ALICE).flatMap((action) =>
    action.type === 'put-down' && action.discard.join() === RUN.join() ? [action.pick] : []
  );
}

describe('Least Showdown candidates for a 8-9-10 sequence', () => {
  it('offers ending the turn without a pick when the open card is the 8', () => {
    expect(picksForRun('8C.0')).toEqual([null, 'open', 'closed']);
  });

  it('requires a pick when the open card is the 9', () => {
    expect(picksForRun('9C.0')).toEqual(['open', 'closed']);
  });

  it('requires a pick when the open card is the 10', () => {
    expect(picksForRun('TC.0')).toEqual(['open', 'closed']);
  });
});
