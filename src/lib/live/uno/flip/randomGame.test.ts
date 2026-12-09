import { describe, expect, it } from 'vitest';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { applyUnoAction } from '../core/actions';
import { isWildKind, parseUnoCard, type UnoColour } from '../core/cards';
import { currentPlayerId, paletteOf } from '../core/table';
import type { UnoAction, UnoTable } from '../core/types';
import { buildFlipDeck, FLIP_HAND_SIZE } from './deck';
import { unoFlipEngine } from './engine';
import { unoFlipRules } from './rules';
import { viewForFlipPlayer } from './view';

const MOVE_TARGET = 300;
const FULL_DECK = [...buildFlipDeck()].sort();

function seededUnit(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return (((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296);
  };
}

function pick<T>(items: readonly T[], unit: () => number): T {
  return items[Math.floor(unit() * items.length)];
}

function allCardsOf(table: UnoTable): string[] {
  return [...Object.values(table.hands).flat(), ...table.drawPile, ...table.discardPile];
}

function chooseAction(table: UnoTable, unit: () => number): { player: string; action: UnoAction } {
  const palette: readonly UnoColour[] = paletteOf(table);
  if (table.colourChoice !== null) {
    return { player: table.colourChoice, action: { type: 'choose-colour', colour: pick(palette, unit) } };
  }
  if (table.caughtWindow && unit() < 0.5) {
    const offender = table.caughtWindow.offenderId;
    const catcher = table.seats.find((seat) => seat !== offender) ?? offender;
    return { player: catcher, action: { type: 'catch' } };
  }
  const player = currentPlayerId(table) ?? table.seats[0];
  const view = viewForFlipPlayer(table, player);
  if (view.options.canChallenge && unit() < 0.6) return { player, action: { type: 'challenge' } };
  if (view.playable.length > 0 && (view.drawnCard === null || unit() < 0.7)) {
    const code = pick(view.playable, unit);
    const card = parseUnoCard(code);
    const colour = card && isWildKind(card.kind) ? { colour: pick(palette, unit) } : {};
    const uno = view.hand.length === 2 && unit() < 0.5 ? { uno: true } : {};
    return { player, action: { type: 'play', card: code, ...colour, ...uno } };
  }
  if (view.options.canPass) return { player, action: { type: 'pass' } };
  return { player, action: { type: 'draw' } };
}

interface GameStats {
  rounds: number;
  flips: number;
  lightMoves: number;
  darkMoves: number;
  sideTurns: Set<string>;
}

function playRandomGame(seed: number, players: string[]): GameStats {
  const unit = seededUnit(seed);
  const randomBelow: RandomBelow = (exclusiveMax) => Math.floor(unit() * exclusiveMax);
  const stats: GameStats = { rounds: 1, flips: 0, lightMoves: 0, darkMoves: 0, sideTurns: new Set() };
  let table = unoFlipEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats: players,
    randomBelow,
  }) as UnoTable;
  for (let move = 0; move < MOVE_TARGET; move += 1) {
    if (table.winnerId !== null) {
      stats.rounds += 1;
      table = unoFlipEngine.startRound({
        round: stats.rounds,
        dealNumber: stats.rounds,
        decks: 1,
        seats: players,
        randomBelow,
      }) as UnoTable;
    }
    const { player, action } = chooseAction(table, unit);
    table = applyUnoAction(unoFlipRules, table, player, action, randomBelow);
    if (table.side === 'dark') stats.darkMoves += 1;
    else stats.lightMoves += 1;
    stats.sideTurns.add(table.side ?? 'light');
    if (table.lastEvent?.effects.includes('flip')) stats.flips += 1;
    expect([...allCardsOf(table)].sort()).toEqual(FULL_DECK);
    for (const seat of players) {
      expect(JSON.stringify(viewForFlipPlayer(table, seat))).not.toContain('/');
    }
  }
  return stats;
}

describe('UNO Flip random games', () => {
  it('conserves all 112 cards through 300 random moves with flips, for two players', () => {
    const stats = playRandomGame(20260, ['ann', 'ben']);
    expect(stats.flips).toBeGreaterThan(0);
    expect(stats.sideTurns).toEqual(new Set(['light', 'dark']));
  });

  it('conserves all 112 cards through 300 random moves with flips, for five players', () => {
    const stats = playRandomGame(7, ['ann', 'ben', 'cy', 'dee', 'eve']);
    expect(stats.flips).toBeGreaterThan(0);
    expect(stats.sideTurns).toEqual(new Set(['light', 'dark']));
  });

  it('deals every hand at full size at the start of each round', () => {
    const unit = seededUnit(99);
    const table = unoFlipEngine.startRound({
      round: 1,
      dealNumber: 1,
      decks: 1,
      seats: ['ann', 'ben', 'cy'],
      randomBelow: (exclusiveMax) => Math.floor(unit() * exclusiveMax),
    }) as UnoTable;
    for (const seat of ['ann', 'ben', 'cy']) {
      expect(table.hands[seat]).toHaveLength(FLIP_HAND_SIZE);
    }
  });
});
