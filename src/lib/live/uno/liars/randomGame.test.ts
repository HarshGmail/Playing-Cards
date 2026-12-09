import { describe, expect, it } from 'vitest';
import { fisherYatesShuffle, type RandomBelow } from '@/lib/cards/shuffle';
import { IllegalLiveActionError } from '../../engine';
import { applyLiarsAction } from './actions';
import { claimCodesFor } from './claims';
import { buildLiarsDeck } from './deck';
import { liarsEngine } from './engine';
import { WILD_DRAW_FOUR_CODE } from './cards';
import { isLiarsRoundOver } from './state';
import type { LiarsAction, LiarsTable } from './types';
import { viewForLiarsPlayer } from './view';

const SEATS = ['p1', 'p2', 'p3', 'p4'];
const MOVE_LIMIT = 300;
const SEEDS = [1, 7, 42, 99, 2026];
const COLOURS = ['red', 'yellow', 'green', 'blue'] as const;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBelowFrom(rng: () => number): RandomBelow {
  return (exclusiveMax) => Math.floor(rng() * exclusiveMax);
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function otherSeatOf(table: LiarsTable, playerId: string, rng: () => number): string {
  return pick(
    table.seats.filter((seat) => seat !== playerId),
    rng
  );
}

function candidatesFor(table: LiarsTable, playerId: string, rng: () => number): LiarsAction[] {
  const view = viewForLiarsPlayer(table, playerId);
  const candidates: LiarsAction[] = [];
  if (table.wildChallenge) {
    if (table.wildChallenge.chooserId === playerId) {
      for (const target of Object.keys(table.wildChallenge.responses)) {
        candidates.push({ type: 'reveal-wild-challenge', target });
      }
    } else {
      for (const card of view.hand) candidates.push({ type: 'answer-wild-challenge', card });
    }
    candidates.push({ type: 'catch' });
    return candidates;
  }
  if (table.claim) {
    if (table.claim.playedById !== playerId) candidates.push({ type: 'challenge' });
    if (table.claim.goingOut && view.turnPlayerId === playerId) candidates.push({ type: 'accept' });
  }
  if (table.caughtWindow) candidates.push({ type: 'catch' });
  if (view.turnPlayerId !== playerId) return candidates;
  candidates.push({ type: 'draw' }, { type: 'pass' });
  const claims = claimCodesFor(table.openFace, table.activeColour);
  for (const card of view.hand) {
    if (card === 'WL') {
      candidates.push({ type: 'play', card, colour: pick(COLOURS, rng) });
      continue;
    }
    candidates.push({ type: 'play', card, swapWith: otherSeatOf(table, playerId, rng) });
    for (const claim of claims) {
      candidates.push({
        type: 'play',
        card,
        faceDown: true,
        claim,
        colour: claim === WILD_DRAW_FOUR_CODE ? pick(COLOURS, rng) : undefined,
        swapWith: otherSeatOf(table, playerId, rng),
        uno: rng() < 0.3 ? true : undefined,
      });
    }
  }
  return candidates;
}

function tryAction(
  table: LiarsTable,
  playerId: string,
  action: LiarsAction,
  randomBelow: RandomBelow
): LiarsTable | null {
  try {
    return applyLiarsAction(table, playerId, action, randomBelow);
  } catch (err) {
    if (err instanceof IllegalLiveActionError) return null;
    throw err;
  }
}

function nextLegalMove(
  table: LiarsTable,
  rng: () => number,
  randomBelow: RandomBelow
): LiarsTable | null {
  const players = fisherYatesShuffle(table.seats, randomBelow);
  for (const playerId of players) {
    const actions = fisherYatesShuffle(candidatesFor(table, playerId, rng), randomBelow);
    for (const action of actions) {
      const next = tryAction(table, playerId, action, randomBelow);
      if (next) return next;
    }
  }
  return null;
}

function everyCodeOf(table: LiarsTable): string[] {
  return [
    ...Object.values(table.hands).flat(),
    ...table.drawPile,
    ...table.discardPile,
    ...Object.values(table.wildChallenge?.responses ?? {}),
  ];
}

describe('Liar\'s UNO deck', () => {
  it('has 112 cards: Regular and Liar\'s number cards, Liar\'s actions and wilds, and Wild Liar\'s Challenges', () => {
    const deck = buildLiarsDeck();
    expect(deck).toHaveLength(112);
    expect(deck.filter((code) => /^[RYGB][0-9]$/.test(code))).toHaveLength(40);
    expect(deck.filter((code) => /^L[RYGB][0-9]$/.test(code))).toHaveLength(40);
    expect(deck.filter((code) => /^L[RYGB][DRS]$/.test(code))).toHaveLength(24);
    expect(deck.filter((code) => code === 'LW4')).toHaveLength(2);
    expect(deck.filter((code) => code === 'WL')).toHaveLength(6);
  });

  it('holds no Regular action cards: every action card is a Liar\'s Card', () => {
    expect(buildLiarsDeck().filter((code) => /^[RYGB][DRS]$/.test(code))).toEqual([]);
  });
});

const COVERED_EFFECTS = new Set<string>();

describe('random Liar\'s UNO games', () => {
  for (const seed of SEEDS) {
    it(`conserves all 112 cards and keeps the round moving for ${MOVE_LIMIT} moves (seed ${seed})`, () => {
      const rng = mulberry32(seed);
      const randomBelow = randomBelowFrom(rng);
      let table = liarsEngine.startRound({
        round: 1,
        dealNumber: 1,
        decks: 1,
        seats: SEATS,
        randomBelow,
      }) as LiarsTable;
      const expected = [...buildLiarsDeck()].sort();
      let moves = 0;
      while (moves < MOVE_LIMIT && !isLiarsRoundOver(table)) {
        const next = nextLegalMove(table, rng, randomBelow);
        expect(next, `stalled after ${moves} moves`).not.toBeNull();
        if (!next) break;
        table = next;
        moves += 1;
        expect([...everyCodeOf(table)].sort()).toEqual(expected);
        for (const effect of table.lastEvent?.effects ?? []) COVERED_EFFECTS.add(effect);
      }
      expect(moves > 0).toBe(true);
    });
  }

  it('reaches the main mechanics across the seeds', () => {
    expect([...COVERED_EFFECTS]).toEqual(
      expect.arrayContaining([
        'face-down',
        'challenge-truth',
        'challenge-lie',
        'claim-stood',
        'drew-penalty',
        'wild-challenge',
        'wild-challenge-truth',
        'hands-passed',
        'draw-two',
        'skip',
      ])
    );
  });
});
