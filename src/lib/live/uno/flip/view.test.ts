import { describe, expect, it } from 'vitest';
import { applyUnoAction } from '../core/actions';
import { storedCardCode } from '../core/faces';
import type { UnoTable } from '../core/types';
import { unoFlipRules } from './rules';
import { viewForFlipPlayer } from './view';

const ALICE = 'alice';
const BOB = 'bob';
const CAROL = 'carol';
const SEATS = [ALICE, BOB, CAROL];
const neverShuffle = () => {
  throw new Error('no shuffle expected');
};

function card(light: string, dark: string): string {
  return storedCardCode(light, dark);
}

function makeTable(overrides: Partial<UnoTable> = {}): UnoTable {
  return {
    round: 1,
    dealNumber: 1,
    seats: SEATS,
    hands: {
      [ALICE]: [card('R1', 'P1'), card('B2', 'U2')],
      [BOB]: [card('G3', 'O3'), card('Y4', 'T4')],
      [CAROL]: [card('G5', 'O5'), card('Y6', 'T6')],
    },
    drawPile: [card('G8', 'O8'), card('B9', 'U9'), card('Y7', 'T7')],
    discardPile: [card('R9', 'P9')],
    side: 'light',
    activeColour: 'red',
    direction: 1,
    turnSeat: 0,
    colourChoice: null,
    penalty: null,
    drawn: null,
    unoCalled: [],
    caughtWindow: null,
    winnerId: null,
    moveCount: 0,
    lastEvent: null,
    ...overrides,
  };
}

function opponentSeat(view: ReturnType<typeof viewForFlipPlayer>, playerId: string) {
  const seat = view.seats.find((entry) => entry.playerId === playerId);
  if (!seat) throw new Error(`no seat for ${playerId}`);
  return seat;
}

describe('UNO Flip view privacy', () => {
  it('shows a player their own hand as the Light Sides only', () => {
    const view = viewForFlipPlayer(makeTable(), ALICE);
    expect(view.hand).toEqual(['R1', 'B2']);
    expect(view.hand.join(' ')).not.toMatch(/[P|U]/);
  });

  it('shows the Dark Sides of each opponent card to the viewer, and never their Light Sides', () => {
    const view = viewForFlipPlayer(makeTable(), ALICE);
    expect(opponentSeat(view, BOB).visibleFaces).toEqual(['O3', 'T4']);
    expect(opponentSeat(view, CAROL).visibleFaces).toEqual(['O5', 'T6']);
    const serialized = JSON.stringify(view);
    for (const hidden of ['"G3"', '"Y4"', '"G5"', '"Y6"']) {
      expect(serialized).not.toContain(hidden);
    }
  });

  it('never sends a stored two-sided code, so no hidden face is recoverable from the view', () => {
    const view = viewForFlipPlayer(makeTable(), ALICE);
    expect(JSON.stringify(view)).not.toContain('/');
  });

  it('gives a viewer no visible faces for their own seat', () => {
    const view = viewForFlipPlayer(makeTable(), ALICE);
    expect(opponentSeat(view, ALICE).visibleFaces).toBeNull();
  });

  it('shows the visible face of the draw pile top and never its hidden face', () => {
    const view = viewForFlipPlayer(makeTable(), ALICE);
    expect(view.drawPileTop).toBe('O8');
    expect(view.drawPileCount).toBe(3);
    expect(JSON.stringify(view)).not.toContain('"G8"');
  });

  it('keeps the same rules on the Dark Side: the viewer sees the Dark Sides of their hand', () => {
    const view = viewForFlipPlayer(
      makeTable({ side: 'dark', activeColour: 'pink', discardPile: [card('R9', 'P9')] }),
      ALICE
    );
    expect(view.hand).toEqual(['P1', 'U2']);
    expect(opponentSeat(view, BOB).visibleFaces).toEqual(['G3', 'Y4']);
    expect(view.drawPileTop).toBe('G8');
    expect(JSON.stringify(view)).not.toContain('"O3"');
  });

  it('shows a spectator every opponent-facing side and no hand', () => {
    const view = viewForFlipPlayer(makeTable(), null);
    expect(view.hand).toEqual([]);
    expect(view.playable).toEqual([]);
    expect(opponentSeat(view, ALICE).visibleFaces).toEqual(['P1', 'U2']);
    expect(opponentSeat(view, BOB).visibleFaces).toEqual(['O3', 'T4']);
    expect(JSON.stringify(view)).not.toContain('"G3"');
  });

  it('shows the drawn card only to the player who drew it', () => {
    const table = makeTable({ turnSeat: 1, drawPile: [card('R2', 'P2'), card('B9', 'U9')] });
    const drawn = applyUnoAction(unoFlipRules, table, BOB, { type: 'draw' }, neverShuffle);
    expect(viewForFlipPlayer(drawn, BOB).drawnCard).toBe('R2');
    expect(viewForFlipPlayer(drawn, ALICE).drawnCard).toBeNull();
    expect(viewForFlipPlayer(drawn, null).drawnCard).toBeNull();
    expect(JSON.stringify(viewForFlipPlayer(drawn, ALICE))).not.toContain('"R2"');
  });

  it('lists playable cards for the player on turn and nothing for anyone else', () => {
    const table = makeTable();
    expect(viewForFlipPlayer(table, ALICE).playable).toEqual(['R1']);
    expect(viewForFlipPlayer(table, BOB).playable).toEqual([]);
  });

  it('reveals the hands only once the round is over, and then the active faces', () => {
    const over = makeTable({
      hands: { [ALICE]: [], [BOB]: [card('G3', 'O3')], [CAROL]: [card('Y4', 'T4')] },
      winnerId: ALICE,
      side: 'dark',
    });
    const view = viewForFlipPlayer(over, ALICE);
    expect(view.revealedHands).toEqual({ [ALICE]: [], [BOB]: ['O3'], [CAROL]: ['T4'] });
    expect(JSON.stringify(view)).not.toContain('/');
  });

  it('carries no card codes in its last event', () => {
    const table = makeTable({ turnSeat: 0 });
    const played = applyUnoAction(unoFlipRules, table, ALICE, { type: 'play', card: 'R1' }, neverShuffle);
    const view = viewForFlipPlayer(played, BOB);
    expect(JSON.stringify(view.lastEvent)).not.toContain('/');
  });
});
