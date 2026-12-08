import { describe, expect, it } from 'vitest';
import type { PublicTableEvent } from './onlineShowdown';
import { describeTableEvent } from './onlineShowdownCopy';

const NAMES: Record<string, string> = { a: 'Harsh', b: 'Vinay' };
const nameOf = (playerId: string) => NAMES[playerId] ?? 'Someone';

function event(overrides: Partial<PublicTableEvent>): PublicTableEvent {
  return {
    seq: 1,
    kind: 'put-down',
    playerId: 'a',
    lap: 1,
    discard: ['KH.0'],
    discardKind: 'single',
    matchedOpenCard: false,
    pick: 'closed',
    pickedOpenCard: null,
    skippedPlayerId: null,
    pickTwoPlayerId: null,
    reshuffled: false,
    penaltyCardCount: 0,
    ...overrides,
  };
}

describe('describeTableEvent', () => {
  it('describes a plain turn', () => {
    expect(describeTableEvent(event({}), 'b', nameOf)).toEqual({
      tone: 'info',
      message: 'Harsh put down K♥ and drew from the deck.',
    });
  });

  it('names the skipped player and speaks to the viewer directly', () => {
    expect(
      describeTableEvent(event({ discard: ['JS.0'], skippedPlayerId: 'b' }), 'b', nameOf).message
    ).toBe('Harsh put down J♠ and drew from the deck. You are skipped.');
  });

  it('describes pick two', () => {
    const copy = describeTableEvent(
      event({
        discard: ['7H.0'],
        pick: 'open',
        pickedOpenCard: '3S.0',
        pickTwoPlayerId: 'b',
        penaltyCardCount: 2,
      }),
      'a',
      nameOf
    );
    expect(copy).toEqual({
      tone: 'pick-two',
      message: 'You put down 7♥ and took 3♠. Vinay takes 2 and is skipped.',
    });
  });

  it('describes a match and a show', () => {
    expect(
      describeTableEvent(event({ matchedOpenCard: true, pick: null }), null, nameOf).message
    ).toBe('Harsh put down K♥ and matched the open card.');
    expect(
      describeTableEvent(
        event({ matchedOpenCard: true, pick: 'open', pickedOpenCard: 'QS.0' }),
        null,
        nameOf
      ).message
    ).toBe('Harsh put down K♥ and matched the open card and took Q♠.');
    expect(describeTableEvent(event({ kind: 'show' }), null, nameOf)).toEqual({
      tone: 'show',
      message: 'Harsh called Show!',
    });
  });
});
