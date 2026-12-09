import { describe, expect, it } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { IllegalLiveActionError } from '../../engine';
import { parseUnoCard } from '../core/cards';
import { applyLiarsAction } from './actions';
import { claimCodesFor } from './claims';
import { liarsEngine } from './engine';
import type { LiarsAction, LiarsTable } from './types';
import { viewForLiarsPlayer } from './view';

const ALICE = 'alice';
const BOB = 'bob';
const CAROL = 'carol';
const TWO_PLAYERS = [ALICE, BOB];
const THREE_PLAYERS = [ALICE, BOB, CAROL];
const FILLER_DRAWS = ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8', 'Y9', 'Y0', 'G1', 'G2'];

const zeroRandom: RandomBelow = () => 0;

function neverShuffle(): number {
  throw new Error('a scripted deck must not be shuffled');
}

function makeTable(hands: Record<string, string[]>, overrides: Partial<LiarsTable> = {}): LiarsTable {
  return {
    round: 1,
    dealNumber: 1,
    seats: Object.keys(hands),
    hands,
    drawPile: [...FILLER_DRAWS],
    discardPile: ['R5'],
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
    openFace: 'R5',
    openHidden: false,
    claim: null,
    wildChallenge: null,
    winnerIds: [],
    reveal: null,
    ...overrides,
  };
}

function act(
  table: LiarsTable,
  playerId: string,
  action: LiarsAction,
  randomBelow: RandomBelow = zeroRandom
): LiarsTable {
  return applyLiarsAction(table, playerId, action, randomBelow);
}

function errorCodeOf(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (err) {
    return err instanceof IllegalLiveActionError ? err.code : null;
  }
}

function allCodesOf(table: LiarsTable): string[] {
  const inHands = Object.values(table.hands).flat();
  const responses = Object.values(table.wildChallenge?.responses ?? {});
  return [...inHands, ...table.drawPile, ...table.discardPile, ...responses];
}

describe('claims', () => {
  it('offers only claims that would be a legal play on the open card', () => {
    const claims = claimCodesFor('R5', 'red');
    expect(claims).toEqual(expect.arrayContaining(['R9', 'B5', 'RD', 'G5', 'W4']));
    expect(claims).not.toEqual(expect.arrayContaining(['BD', 'B3', 'GS']));
  });

  it('follows the colour of a wild open card', () => {
    const claims = claimCodesFor('WL', 'green');
    expect(claims).toEqual(expect.arrayContaining(['G1', 'GR', 'W4']));
    expect(claims).not.toContain('R5');
  });

  it('matches a number claim by number only when the open card is a number', () => {
    expect(claimCodesFor('W4', 'blue')).toEqual(expect.arrayContaining(['B1', 'W4']));
    expect(claimCodesFor('W4', 'blue')).not.toContain('R5');
  });
});

describe('face-down plays', () => {
  it('rejects a Liar\'s Card played face up', () => {
    const table = makeTable({ [ALICE]: ['LR9', 'G7'], [BOB]: ['G1'] });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'LR9' }))).toBe('LIARS_CARD_FACE_DOWN');
  });

  it('rejects a claim that is not a legal play on the open card', () => {
    const table = makeTable({ [ALICE]: ['LG5', 'G7'], [BOB]: ['G1'] });
    expect(
      errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'LG5', faceDown: true, claim: 'GR' }))
    ).toBe('IMPLAUSIBLE_CLAIM');
  });

  it('hides the card and shows only the claim on the open card', () => {
    const table = makeTable({ [ALICE]: ['LG5', 'G7'], [BOB]: ['G1'] });
    const after = act(table, ALICE, { type: 'play', card: 'LG5', faceDown: true, claim: 'R5' });
    const view = viewForLiarsPlayer(after, BOB);
    expect(view.openCard).toBe('R5');
    expect(view.openHidden).toBe(true);
    expect(view.claim).toMatchObject({ playedById: ALICE, claimedCode: 'R5', goingOut: false });
    expect(view.turnPlayerId).toBe(BOB);
  });

  it('requires the colour for a Wild Draw Four claim and refuses it for others', () => {
    const table = makeTable({ [ALICE]: ['LW4', 'LR9', 'G7'], [BOB]: ['G1'] });
    expect(
      errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'LW4', faceDown: true, claim: 'W4' }))
    ).toBe('COLOUR_REQUIRED');
    expect(
      errorCodeOf(() =>
        act(table, ALICE, { type: 'play', card: 'LR9', faceDown: true, claim: 'R9', colour: 'blue' })
      )
    ).toBe('COLOUR_NOT_ALLOWED');
    const played = act(table, ALICE, { type: 'play', card: 'LW4', faceDown: true, claim: 'W4', colour: 'blue' });
    expect(played.activeColour).toBe('blue');
    expect(played.penalty).toMatchObject({ targetId: BOB, amount: 4, source: 'wild-draw-four' });
  });

  it('lets a Regular card go face down as a bluff, and counts it as the claim if nobody challenges', () => {
    const table = makeTable({ [ALICE]: ['R3', 'G7'], [BOB]: ['G1', 'G2'] });
    const bluffed = act(table, ALICE, { type: 'play', card: 'R3', faceDown: true, claim: 'R8' });
    expect(bluffed.claim?.actualCode).toBe('R3');
    const closed = act(bluffed, BOB, { type: 'draw' });
    expect(closed.claim).toBeNull();
    expect(closed.openFace).toBe('R8');
    expect(closed.openHidden).toBe(true);
  });

  it('holds a claimed Draw Two as a penalty for the next player, with no stacking', () => {
    const table = makeTable({ [ALICE]: ['LRD', 'G7'], [BOB]: ['G1', 'G2'], [CAROL]: ['G3'] });
    const played = act(table, ALICE, { type: 'play', card: 'LRD', faceDown: true, claim: 'RD' }, zeroRandom);
    expect(played.penalty).toMatchObject({ targetId: BOB, amount: 2, source: 'draw-two' });
    expect(played.turnSeat).toBe(1);
    expect(errorCodeOf(() => act(played, BOB, { type: 'play', card: 'G1' }))).toBe('MUST_TAKE_PENALTY');
  });

  it('skips the next player when the claimed card is a Skip', () => {
    const table = makeTable({ [ALICE]: ['LRS', 'G7'], [BOB]: ['G1'], [CAROL]: ['G3'] }, { turnSeat: 0 });
    const played = act(table, ALICE, { type: 'play', card: 'LRS', faceDown: true, claim: 'RS' });
    expect(played.turnSeat).toBe(2);
  });

  it('reverses direction when the claimed card is a Reverse', () => {
    const table = makeTable({ [ALICE]: ['LRR', 'G7'], [BOB]: ['G1'], [CAROL]: ['G3'] });
    const played = act(table, ALICE, { type: 'play', card: 'LRR', faceDown: true, claim: 'RR' });
    expect(played.direction).toBe(-1);
    expect(played.turnSeat).toBe(2);
  });

  it('passes hands on a face-down zero once the claim closes', () => {
    const table = makeTable({ [ALICE]: ['LR0', 'G7', 'G8'], [BOB]: ['G1'], [CAROL]: ['G3'] });
    const played = act(table, ALICE, { type: 'play', card: 'LR0', faceDown: true, claim: 'R0' });
    expect(played.hands[ALICE]).toEqual(['G7', 'G8']);
    const closed = act(played, BOB, { type: 'draw' });
    expect(closed.hands[BOB]).toEqual(['G7', 'G8', 'Y1']);
    expect(closed.hands[CAROL]).toEqual(['G1']);
    expect(closed.hands[ALICE]).toEqual(['G3']);
  });

  it('swaps hands on a face-up seven with the player chosen', () => {
    const table = makeTable({ [ALICE]: ['R7', 'G7'], [BOB]: ['G1', 'G2'] });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'R7' }))).toBe('SWAP_TARGET_REQUIRED');
    const swapped = act(table, ALICE, { type: 'play', card: 'R7', swapWith: BOB });
    expect(swapped.hands[ALICE]).toEqual(['G1', 'G2']);
    expect(swapped.hands[BOB]).toEqual(['G7']);
    expect(swapped.lastEvent?.effects).toContain('hands-swapped');
  });

  it('passes hands on a face-up zero straight away', () => {
    const table = makeTable({ [ALICE]: ['R0', 'G7'], [BOB]: ['G1'], [CAROL]: ['G3', 'G4'] });
    const passed = act(table, ALICE, { type: 'play', card: 'R0' });
    expect(passed.hands[BOB]).toEqual(['G7']);
    expect(passed.hands[CAROL]).toEqual(['G1']);
    expect(passed.hands[ALICE]).toEqual(['G3', 'G4']);
  });

  it('makes a player who goes out on a face-down card wait for the window to close', () => {
    const table = makeTable({ [ALICE]: ['LR9'], [BOB]: ['G1', 'G2'] });
    const out = act(table, ALICE, { type: 'play', card: 'LR9', faceDown: true, claim: 'R9' });
    expect(out.winnerId).toBe(ALICE);
    expect(liarsEngine.isRoundOver(out)).toBe(false);
    expect(errorCodeOf(() => act(out, BOB, { type: 'draw' }))).toBe('CLAIM_PENDING');
    const accepted = act(out, BOB, { type: 'accept' });
    expect(liarsEngine.isRoundOver(accepted)).toBe(true);
    expect(liarsEngine.roundScores(accepted)).toEqual({
      enteredBy: ALICE,
      entries: [
        { playerId: ALICE, value: 0 },
        { playerId: BOB, value: 1 + 2 },
      ],
    });
  });
});

describe('challenges', () => {
  it('makes the challenger draw 1 when the claim was true, and keeps the effect', () => {
    const table = makeTable({ [ALICE]: ['LR9', 'G7'], [BOB]: ['G1', 'G2'] });
    const played = act(table, ALICE, { type: 'play', card: 'LR9', faceDown: true, claim: 'R9' });
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(challenged.hands[BOB]).toHaveLength(3);
    expect(challenged.reveal).toEqual({ playerId: ALICE, code: 'LR9', verdict: 'truth' });
    expect(challenged.claim).toBeNull();
    expect(challenged.openHidden).toBe(false);
    expect(challenged.lastEvent?.effects).toContain('challenge-truth');
  });

  it('makes the bluffer take a lie back, draw 1 and cancel the claimed effect', () => {
    const table = makeTable({ [ALICE]: ['LRD', 'G7'], [BOB]: ['G1', 'G2'], [CAROL]: ['G3'] });
    const played = act(table, ALICE, { type: 'play', card: 'LRD', faceDown: true, claim: 'RS' });
    expect(played.turnSeat).toBe(2);
    const caught = act(played, BOB, { type: 'challenge' });
    expect(caught.hands[ALICE]).toEqual(['G7', 'LRD', 'Y1']);
    expect(caught.penalty).toBeNull();
    expect(caught.openFace).toBe('R5');
    expect(caught.openHidden).toBe(false);
    expect(caught.activeColour).toBe('red');
    expect(caught.turnSeat).toBe(1);
    expect(caught.reveal).toEqual({ playerId: ALICE, code: 'LRD', verdict: 'lie' });
    expect(caught.lastEvent?.effects).toContain('challenge-lie');
  });

  it('makes a caught Regular card face down draw 6, even when the claim was true', () => {
    const table = makeTable({ [ALICE]: ['R3', 'G7'], [BOB]: ['G1', 'G2'] });
    const played = act(table, ALICE, { type: 'play', card: 'R3', faceDown: true, claim: 'R3' });
    const caught = act(played, BOB, { type: 'challenge' });
    expect(caught.hands[ALICE]).toHaveLength(1 + 1 + 6);
    expect(caught.hands[ALICE]).toContain('R3');
    expect(caught.lastEvent?.effects).toContain('challenge-regular');
  });

  it('does not let the bluffer challenge their own card', () => {
    const table = makeTable({ [ALICE]: ['LG5', 'G7'], [BOB]: ['G1'] });
    const played = act(table, ALICE, { type: 'play', card: 'LG5', faceDown: true, claim: 'G5' });
    expect(errorCodeOf(() => act(played, ALICE, { type: 'challenge' }))).toBe('CANNOT_CHALLENGE_OWN');
  });

  it('lets the claim stand when nobody challenges, and the next draw applies the penalty', () => {
    const table = makeTable({ [ALICE]: ['LRD', 'G7'], [BOB]: ['G1', 'G2'], [CAROL]: ['G3'] });
    const played = act(table, ALICE, { type: 'play', card: 'LRD', faceDown: true, claim: 'RD' });
    const drawn = act(played, BOB, { type: 'draw' });
    expect(drawn.hands[BOB]).toHaveLength(4);
    expect(drawn.turnSeat).toBe(2);
    expect(drawn.lastEvent?.effects).toEqual(expect.arrayContaining(['claim-stood', 'drew-penalty']));
  });

  it('does not reveal the card, or its identity, to the others while the claim is open', () => {
    const table = makeTable({ [ALICE]: ['LB7', 'G7'], [BOB]: ['G1'], [CAROL]: ['G3'] });
    const played = act(table, ALICE, { type: 'play', card: 'LB7', faceDown: true, claim: 'R8' });
    expect(JSON.stringify(viewForLiarsPlayer(played, CAROL))).not.toContain('LB7');
    expect(JSON.stringify(viewForLiarsPlayer(played, ALICE))).not.toContain('LB7');
  });

  it('gives the bluffer back a going-out card on a caught lie, and play carries on', () => {
    const table = makeTable({ [ALICE]: ['LB7'], [BOB]: ['G1', 'G2'] });
    const out = act(table, ALICE, { type: 'play', card: 'LB7', faceDown: true, claim: 'R7' });
    const caught = act(out, BOB, { type: 'challenge' });
    expect(caught.winnerId).toBeNull();
    expect(caught.winnerIds).toEqual([]);
    expect(caught.hands[ALICE]).toHaveLength(2);
    expect(liarsEngine.isRoundOver(caught)).toBe(false);
    expect(caught.turnSeat).toBe(1);
  });

  it('ends the round on a going-out card that is challenged and proves true', () => {
    const table = makeTable({ [ALICE]: ['LR9'], [BOB]: ['G1', 'G2'] });
    const out = act(table, ALICE, { type: 'play', card: 'LR9', faceDown: true, claim: 'R9' });
    const proven = act(out, BOB, { type: 'challenge' });
    expect(liarsEngine.isRoundOver(proven)).toBe(true);
    expect(proven.winnerIds).toEqual([ALICE]);
    expect(proven.hands[BOB]).toHaveLength(3);
  });

  it('puts back the hidden card underneath when a bluff on top of it is caught', () => {
    const table = makeTable({ [ALICE]: ['LG5', 'G7'], [BOB]: ['LB5', 'G1'], [CAROL]: ['G3', 'G4'] });
    const first = act(table, ALICE, { type: 'play', card: 'LG5', faceDown: true, claim: 'G5' });
    const second = act(first, BOB, { type: 'play', card: 'LB5', faceDown: true, claim: 'G9' });
    const caught = act(second, CAROL, { type: 'challenge' });
    const view = viewForLiarsPlayer(caught, ALICE);
    expect(view.openCard).toBe('G5');
    expect(view.openHidden).toBe(true);
    expect(view.activeColour).toBe('green');
    expect(view.turnPlayerId).toBe(CAROL);
  });
});

describe('drawing', () => {
  it('lets the drawn Liar\'s Card be played face down, and ends the turn if it is not played', () => {
    const table = makeTable({ [ALICE]: ['B1', 'G7'], [BOB]: ['G1'] }, { drawPile: ['LB4', 'Y2'] });
    const drawn = act(table, ALICE, { type: 'draw' });
    expect(drawn.drawn).toEqual({ playerId: ALICE, code: 'LB4' });
    const passed = act(drawn, ALICE, { type: 'pass' });
    expect(passed.turnSeat).toBe(1);
    expect(passed.hands[ALICE]).toContain('LB4');
  });

  it('ends the turn at once when the drawn card cannot be played', () => {
    const table = makeTable({ [ALICE]: ['G1', 'G7'], [BOB]: ['G1'] }, { drawPile: ['Y2', 'Y3'] });
    const drawn = act(table, ALICE, { type: 'draw' });
    expect(drawn.drawn).toBeNull();
    expect(drawn.turnSeat).toBe(1);
  });

  it('lets a drawn playable card be played face up', () => {
    const table = makeTable({ [ALICE]: ['G1', 'G7'], [BOB]: ['G1'] }, { drawPile: ['R2', 'Y3'] });
    const drawn = act(table, ALICE, { type: 'draw' });
    const played = act(drawn, ALICE, { type: 'play', card: 'R2' });
    expect(played.openFace).toBe('R2');
    expect(played.turnSeat).toBe(1);
  });
});

describe('wild liar\'s challenge', () => {
  it('needs a colour and cannot be played face down', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['G1'], [CAROL]: ['G3'] });
    expect(errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'WL' }))).toBe('COLOUR_REQUIRED');
    expect(
      errorCodeOf(() => act(table, ALICE, { type: 'play', card: 'WL', faceDown: true, colour: 'red' }))
    ).toBe('WILD_CHALLENGE_FACE_UP');
  });

  it('makes every other player put a colour card down when they hold one', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['R1', 'G2'], [CAROL]: ['Y3', 'G4'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    expect(started.activeColour).toBe('green');
    expect(errorCodeOf(() => act(started, BOB, { type: 'answer-wild-challenge', card: 'R1' }))).toBe(
      'COLOUR_CARD_REQUIRED'
    );
    const answered = act(started, BOB, { type: 'answer-wild-challenge', card: 'G2' });
    expect(answered.wildChallenge?.responses[BOB]).toBe('G2');
    expect(answered.hands[BOB]).toEqual(['R1']);
  });

  it('lets a player with no colour card put any card down as a lie', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['R1'], [CAROL]: ['G3'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    const answered = act(started, BOB, { type: 'answer-wild-challenge', card: 'R1' });
    expect(answered.wildChallenge?.responses[BOB]).toBe('R1');
  });

  it('keeps the other actions locked until every card is down, then reveals one at a time', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['R1'], [CAROL]: ['G3'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    expect(errorCodeOf(() => act(started, BOB, { type: 'draw' }))).toBe('WILD_CHALLENGE_IN_PROGRESS');
    const bobAnswered = act(started, BOB, { type: 'answer-wild-challenge', card: 'R1' });
    expect(errorCodeOf(() => act(bobAnswered, ALICE, { type: 'reveal-wild-challenge', target: BOB }))).toBe(
      'AWAITING_ANSWERS'
    );
    const carolAnswered = act(bobAnswered, CAROL, { type: 'answer-wild-challenge', card: 'G3' });
    expect(viewForLiarsPlayer(carolAnswered, ALICE).wildChallenge?.awaitingIds).toEqual([]);
    const bobRevealed = act(carolAnswered, ALICE, { type: 'reveal-wild-challenge', target: BOB });
    expect(bobRevealed.hands[BOB]).toHaveLength(2);
    expect(bobRevealed.wildChallenge?.reveals).toEqual([
      { playerId: BOB, code: 'R1', verdict: 'lie' },
    ]);
    expect(bobRevealed.lastEvent?.effects).toContain('wild-challenge-caught');
  });

  it('stops at the first truthful card, discards it and the unchecked cards under the challenge', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['R1', 'G2'], [CAROL]: ['G3', 'Y4'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    const bobAnswered = act(started, BOB, { type: 'answer-wild-challenge', card: 'G2' });
    const carolAnswered = act(bobAnswered, CAROL, { type: 'answer-wild-challenge', card: 'G3' });
    const carolRevealed = act(carolAnswered, ALICE, { type: 'reveal-wild-challenge', target: CAROL });
    expect(carolRevealed.wildChallenge).toBeNull();
    expect(carolRevealed.turnSeat).toBe(1);
    expect(carolRevealed.discardPile.slice(-3)).toEqual(['G2', 'G3', 'WL']);
    expect(carolRevealed.hands[BOB]).toEqual(['R1']);
    expect(carolRevealed.activeColour).toBe('green');
  });

  it('shares the win when several players empty their hands on the same challenge', () => {
    const table = makeTable({ [ALICE]: ['WL'], [BOB]: ['G2'], [CAROL]: ['G3'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    const bobAnswered = act(started, BOB, { type: 'answer-wild-challenge', card: 'G2' });
    const carolAnswered = act(bobAnswered, CAROL, { type: 'answer-wild-challenge', card: 'G3' });
    const finished = act(carolAnswered, ALICE, { type: 'reveal-wild-challenge', target: BOB });
    expect(finished.winnerIds).toEqual([ALICE, BOB, CAROL]);
    expect(liarsEngine.isRoundOver(finished)).toBe(true);
    expect(liarsEngine.roundScores(finished)?.entries).toEqual([
      { playerId: ALICE, value: 0 },
      { playerId: BOB, value: 0 },
      { playerId: CAROL, value: 0 },
    ]);
  });

  it('refuses reveals from anyone but the player who played the challenge', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['G2'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    const answered = act(started, BOB, { type: 'answer-wild-challenge', card: 'G2' });
    expect(errorCodeOf(() => act(answered, BOB, { type: 'reveal-wild-challenge', target: BOB }))).toBe(
      'NOT_CHOOSER'
    );
  });
});

describe('scoring and winning', () => {
  it('scores the cards left in the other hands, with Liar\'s actions and wilds at their face value', () => {
    const table = makeTable({ [ALICE]: ['G7'], [BOB]: ['LBD', 'LW4', 'G9'] }, { winnerIds: [ALICE], winnerId: ALICE });
    expect(liarsEngine.roundScores(table)?.entries).toEqual([
      { playerId: ALICE, value: 0 },
      { playerId: BOB, value: 20 + 50 + 9 },
    ]);
  });

  it('reports no scores while the round is live', () => {
    expect(liarsEngine.roundScores(makeTable({ [ALICE]: ['G7'], [BOB]: ['G9'] }))).toBeNull();
  });

  it('refuses moves once the round is over', () => {
    const table = makeTable({ [ALICE]: ['G7'], [BOB]: ['G9'] }, { winnerIds: [ALICE], winnerId: ALICE });
    expect(errorCodeOf(() => act(table, BOB, { type: 'draw' }))).toBe('ROUND_OVER');
  });

  it('lets a face-up Regular card go out at once', () => {
    const table = makeTable({ [ALICE]: ['R3'], [BOB]: ['G9'] });
    const out = act(table, ALICE, { type: 'play', card: 'R3' });
    expect(out.winnerIds).toEqual([ALICE]);
    expect(liarsEngine.isRoundOver(out)).toBe(true);
  });
});

describe('UNO on a face-down card', () => {
  it('opens a Caught window when a face-down play leaves one card without the call', () => {
    const table = makeTable({ [ALICE]: ['LR9', 'G7'], [BOB]: ['G1', 'G2'] });
    const played = act(table, ALICE, { type: 'play', card: 'LR9', faceDown: true, claim: 'R9' });
    expect(played.caughtWindow).toEqual({ offenderId: ALICE });
    const caught = act(played, BOB, { type: 'catch' });
    expect(caught.hands[ALICE]).toHaveLength(3);
  });

  it('records the call when the flag is set on a face-down play', () => {
    const table = makeTable({ [ALICE]: ['LR9', 'G7'], [BOB]: ['G1', 'G2'] });
    const played = act(table, ALICE, { type: 'play', card: 'LR9', faceDown: true, claim: 'R9', uno: true });
    expect(played.unoCalled).toEqual([ALICE]);
    expect(played.caughtWindow).toBeNull();
  });
});

describe('view privacy', () => {
  it('never sends a face-down card, a wild challenge answer, or the draw pile to the other players', () => {
    const table = makeTable({ [ALICE]: ['LB7', 'G7'], [BOB]: ['G1'], [CAROL]: ['G3'] });
    const played = act(table, ALICE, { type: 'play', card: 'LB7', faceDown: true, claim: 'R8' });
    for (const viewer of [BOB, CAROL]) {
      const serialised = JSON.stringify(viewForLiarsPlayer(played, viewer));
      expect(serialised).not.toContain('"LB7"');
      expect(serialised).not.toContain('"B7"');
      expect(serialised).not.toContain('"drawPile"');
    }
    expect(viewForLiarsPlayer(played, BOB).drawnCard).toBeNull();
  });

  it('keeps a face-down answer to a Wild Liar\'s Challenge hidden until its reveal', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['LR2'], [CAROL]: ['G3'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    const answered = act(started, BOB, { type: 'answer-wild-challenge', card: 'LR2' });
    const beforeReveal = JSON.stringify(viewForLiarsPlayer(answered, CAROL));
    expect(beforeReveal).not.toContain('"LR2"');
    const chooserView = viewForLiarsPlayer(answered, ALICE);
    expect(chooserView.wildChallenge?.answeredIds).toEqual([BOB]);
    expect(JSON.stringify(chooserView)).not.toContain('"LR2"');
  });

  it('shows the identity only after the challenge reveals it', () => {
    const table = makeTable({ [ALICE]: ['LG5', 'G7'], [BOB]: ['G1', 'G2'] });
    const played = act(table, ALICE, { type: 'play', card: 'LG5', faceDown: true, claim: 'G5' });
    const challenged = act(played, BOB, { type: 'challenge' });
    expect(JSON.stringify(viewForLiarsPlayer(challenged, CAROL))).toContain('"LG5"');
    expect(challenged.reveal).toEqual({ playerId: ALICE, code: 'LG5', verdict: 'truth' });
  });

  it('shows the drawn card only to the player who drew it', () => {
    const table = makeTable({ [ALICE]: ['G7', 'G8'], [BOB]: ['G1'] }, { drawPile: ['LB4'] });
    const drawn = act(table, ALICE, { type: 'draw' });
    expect(viewForLiarsPlayer(drawn, ALICE).drawnCard).toBe('LB4');
    expect(viewForLiarsPlayer(drawn, BOB).drawnCard).toBeNull();
    expect(viewForLiarsPlayer(drawn, BOB).hand).toEqual(['G1']);
  });

  it('exposes the open card as a wild Liar\'s Challenge, not the deck card underneath', () => {
    const table = makeTable({ [ALICE]: ['WL', 'G7'], [BOB]: ['G1'], [CAROL]: ['G3'] });
    const started = act(table, ALICE, { type: 'play', card: 'WL', colour: 'green' });
    expect(viewForLiarsPlayer(started, BOB).openCard).toBe('WL');
    expect(parseUnoCard(viewForLiarsPlayer(started, BOB).openCard)).toBeNull();
  });
});

describe('deal', () => {
  it('deals seven cards each and turns up a number card that is not an action', () => {
    const table = liarsEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: THREE_PLAYERS,
      randomBelow: zeroRandom,
    });
    expect(THREE_PLAYERS.map((playerId) => table.hands[playerId].length)).toEqual([7, 7, 7]);
    expect(table.discardPile).toHaveLength(1);
    expect(table.openFace).toMatch(/^[RYGB][0-9]$/);
    expect(allCodesOf(table)).toHaveLength(112);
  });

  it('uses two seats for a two-player table', () => {
    const table = liarsEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: TWO_PLAYERS,
      randomBelow: zeroRandom,
    });
    expect(table.seats).toEqual(TWO_PLAYERS);
  });
});
