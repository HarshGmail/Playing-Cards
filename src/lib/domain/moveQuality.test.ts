import { describe, expect, it } from 'vitest';
import { toCompactCard } from '@/lib/cards/compactCards';
import { buildShoe, showdownCardLabel, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import type { OnlineShowdownRound } from '@/lib/db/collections';
import {
  applyPutDown,
  applyShow,
  startRound,
  type PickSource,
  type ShowdownTable,
} from './onlineShowdown';
import { buildRoundHistory } from './onlineShowdownHistory';
import {
  idealShows,
  matchMoveQuality,
  moveQualityForRound,
  showOpportunities,
  type MatchMoveQualityRound,
  type MoveQualityRound,
  type PlayerMoveQuality,
  type TurnMoveQuality,
} from './moveQuality';

const MATCH_ID = 'match-move-quality';
const DEAL_NUMBER = 1;
const NOW = new Date('2026-12-08T10:00:00Z');
const PLAYER_ONE = 'p1';
const PLAYER_TWO = 'p2';
const SEATS = [PLAYER_ONE, PLAYER_TWO];
const DECK_SUFFIX = '.0';
const JOKER_CARD = 'QC';
const FIRST_OPEN_CARD = '2H';
const CLOSED_DECK_TOP = ['AS', 'AD', '2D'];
const DEALT_IN_DEAL_ORDER = [
  'KS',
  '9S',
  '2C',
  '9C',
  'AH',
  '8D',
  '3D',
  '8S',
  '4C',
  '9H',
  '5H',
  '8H',
  '6D',
  '7C',
];
const PLAYER_ONE_HIGH_CARD = 'KS';
const PLAYER_ONE_LOW_CARD = '2C';
const PLAYER_ONE_LATE_CARD = '6D';
const PLAYER_TWO_CARD = '9S';
const PLAYER_TWO_LATER_CARD = '9C';
const FIRST_TURN_INDEX = 0;
const LATE_TURN_INDEX = 2;
const FIRST_LAP = 1;
const PLAYER_ONE_START_TOTAL = 31;
const KS_POINTS = 10;
const AD_POINTS = 1;
const KS_TO_6D_POINT_GAP = 4;
const KS_TO_2C_POINT_GAP = 8;
const PLAYER_ONE_MAIN_TURNS = 2;
const MAIN_ROUND_MISSED_WINS = 2;
const SINGLE_ROUND_MISSED_WINS = 1;
const PLAYER_ONE_LUCK_IN_MAIN = 1 - 258 / 44;
const PLAYER_TWO_LUCK_IN_MAIN = (1 - 238 / 44 + (2 - 231 / 42)) / 2;
const BEST_MOVE_PCT_ACROSS_ROUNDS = 100 / 3;

function withDeckSuffix(card: string): ShowdownCardCode {
  return `${card}${DECK_SUFFIX}`;
}

function shoeWithScriptedTop(): ShowdownCardCode[] {
  const scripted = [...DEALT_IN_DEAL_ORDER, JOKER_CARD, FIRST_OPEN_CARD, ...CLOSED_DECK_TOP];
  const rest = buildShoe(1).filter((code) => !scripted.includes(toCompactCard(code)));
  return [...scripted.map(withDeckSuffix), ...rest];
}

function freshTable(): ShowdownTable {
  return startRound({
    round: 1,
    dealNumber: DEAL_NUMBER,
    decks: 1,
    seats: SEATS,
    shuffledDeck: shoeWithScriptedTop(),
  });
}

function putDown(
  table: ShowdownTable,
  playerId: string,
  card: string,
  pick: PickSource | null
): ShowdownTable {
  return applyPutDown(table, playerId, { discard: [withDeckSuffix(card)], pick }, () => 0);
}

function historyOf(table: ShowdownTable): OnlineShowdownRound {
  return buildRoundHistory({
    matchId: MATCH_ID,
    dealNumber: DEAL_NUMBER,
    table,
    outcome: 'show',
    now: NOW,
  });
}

function mainRoundDoc(): OnlineShowdownRound {
  let table = freshTable();
  table = putDown(table, PLAYER_ONE, PLAYER_ONE_LOW_CARD, 'open');
  table = putDown(table, PLAYER_TWO, PLAYER_TWO_CARD, 'closed');
  table = putDown(table, PLAYER_ONE, PLAYER_ONE_LATE_CARD, 'closed');
  table = putDown(table, PLAYER_TWO, PLAYER_TWO_LATER_CARD, 'closed');
  table = applyShow(table, PLAYER_ONE);
  return historyOf(table);
}

function singleShowRoundDoc(): OnlineShowdownRound {
  let table = freshTable();
  table = putDown(table, PLAYER_ONE, PLAYER_ONE_HIGH_CARD, 'open');
  table = putDown(table, PLAYER_TWO, PLAYER_TWO_CARD, 'closed');
  table = applyShow(table, PLAYER_ONE);
  return historyOf(table);
}

function turnAt(turns: TurnMoveQuality[], turnIndex: number): TurnMoveQuality {
  const turn = turns.find((candidate) => candidate.turnIndex === turnIndex);
  if (!turn) throw new Error(`No put-down turn at index ${turnIndex}`);
  return turn;
}

function withScores(
  round: OnlineShowdownRound,
  scores: Record<string, number | null>
): OnlineShowdownRound {
  return {
    ...round,
    players: round.players.map((player) => ({ ...player, score: scores[player.userId] ?? null })),
  };
}

function withShowCorrectness(round: OnlineShowdownRound, correct: boolean): OnlineShowdownRound {
  return { ...round, show: round.show && { ...round.show, correct } };
}

function asCancelled(round: OnlineShowdownRound): OnlineShowdownRound {
  return { ...round, outcome: 'cancelled' };
}

function entryFor(entries: PlayerMoveQuality[], userId: string): PlayerMoveQuality | undefined {
  return entries.find((entry) => entry.userId === userId);
}

function withoutRoundResults(entry: PlayerMoveQuality): PlayerMoveQuality {
  return { ...entry, roundsWon: 0, wrongShows: 0 };
}

describe('showOpportunities', () => {
  it('lists every turn a seat was strictly lowest, with the lowest rival total and whether it showed', () => {
    const opportunities = showOpportunities(mainRoundDoc());

    expect(opportunities.map((entry) => [entry.seat, entry.turnIndex, entry.showed])).toEqual([
      [0, 0, false],
      [0, 2, false],
      [0, 4, true],
    ]);
    for (const entry of opportunities) {
      expect(entry.lowestOtherTotal).toBeGreaterThan(entry.total);
    }
  });
});

describe('idealShows', () => {
  it('finds the earliest turn where a seat could show and win, and counts the missed chances', () => {
    const analysis = idealShows(mainRoundDoc());

    expect(analysis.winner).toEqual({
      seat: 0,
      userId: PLAYER_ONE,
      lap: FIRST_LAP,
      turnIndex: FIRST_TURN_INDEX,
      total: PLAYER_ONE_START_TOTAL,
    });
    const [playerOne, playerTwo] = analysis.seats;
    expect(playerOne.missedWinningShows).toBe(MAIN_ROUND_MISSED_WINS);
    expect(playerOne.firstOpportunity?.turnIndex).toBe(FIRST_TURN_INDEX);
    expect(playerTwo.missedWinningShows).toBe(0);
    expect(playerTwo.firstOpportunity).toBeNull();
  });

  it('does not count the turn a seat actually showed as a missed chance', () => {
    const analysis = idealShows(singleShowRoundDoc());

    expect(analysis.seats[0].missedWinningShows).toBe(SINGLE_ROUND_MISSED_WINS);
  });
});

describe('moveQualityForRound', () => {
  it('gives positive regret when a low card goes down while a high card stays in hand', () => {
    const quality = moveQualityForRound(mainRoundDoc());
    if (quality === null) throw new Error('expected analysable round');
    const openTwo = showdownCardLabel(FIRST_OPEN_CARD);
    const highCard = showdownCardLabel(PLAYER_ONE_HIGH_CARD);

    const firstTurn = turnAt(quality.turns, FIRST_TURN_INDEX);

    expect(firstTurn.regret).toBeCloseTo(KS_TO_2C_POINT_GAP, 6);
    expect(firstTurn.isBestMove).toBe(false);
    expect(firstTurn.bestDescription).toBe(
      `Put down ${highCard}, take ${openTwo} from the open pile`
    );
  });

  it('scores the best move with zero regret', () => {
    const quality = moveQualityForRound(singleShowRoundDoc());
    if (quality === null) throw new Error('expected analysable round');

    const [playerOne] = quality.seats;

    expect(turnAt(quality.turns, FIRST_TURN_INDEX).regret).toBeCloseTo(0, 6);
    expect(turnAt(quality.turns, FIRST_TURN_INDEX).isBestMove).toBe(true);
    expect(playerOne.bestMoves).toBe(1);
    expect(playerOne.bestMovePct).toBe(100);
    expect(playerOne.avgRegret).toBeCloseTo(0, 6);
  });

  it('measures regret against the expected unknown card and the hindsight best with the real draw', () => {
    const quality = moveQualityForRound(mainRoundDoc());
    if (quality === null) throw new Error('expected analysable round');

    const lateTurn = turnAt(quality.turns, LATE_TURN_INDEX);

    expect(lateTurn.regret).toBeCloseTo(KS_TO_6D_POINT_GAP, 6);
    expect(lateTurn.hindsightBestTotal).toBe(PLAYER_ONE_START_TOTAL - KS_POINTS + AD_POINTS);
  });

  it('reports luck from closed draws, negative when the draw beat the expectation', () => {
    const quality = moveQualityForRound(mainRoundDoc());
    if (quality === null) throw new Error('expected analysable round');
    const [playerOne, playerTwo] = quality.seats;

    expect(playerOne.closedDraws).toBe(1);
    expect(playerOne.luck).toBeCloseTo(PLAYER_ONE_LUCK_IN_MAIN, 6);
    expect(playerOne.turns).toBe(PLAYER_ONE_MAIN_TURNS);
    expect(playerTwo.closedDraws).toBe(2);
    expect(playerTwo.luck).toBeCloseTo(PLAYER_TWO_LUCK_IN_MAIN, 6);
  });

  it('returns null for rounds recorded before moves were stored', () => {
    const legacyRound: MoveQualityRound = { ...mainRoundDoc(), moves: undefined };

    expect(moveQualityForRound(legacyRound)).toBeNull();
  });
});

describe('matchMoveQuality', () => {
  it('sums each player across rounds and skips rounds without moves', () => {
    const legacyRound: MatchMoveQualityRound = { ...mainRoundDoc(), moves: undefined };
    const singleRound = singleShowRoundDoc();

    const withLegacy = matchMoveQuality([mainRoundDoc(), singleRound, legacyRound]);
    const withoutLegacy = matchMoveQuality([mainRoundDoc(), singleRound]);
    const playerOne = withoutLegacy.find((entry) => entry.userId === PLAYER_ONE);

    expect(withLegacy.map(withoutRoundResults)).toEqual(withoutLegacy.map(withoutRoundResults));
    expect(playerOne).toBeDefined();
    expect(playerOne?.rounds).toBe(2);
    expect(playerOne?.idealShowWins).toBe(2);
    expect(playerOne?.turns).toBe(PLAYER_ONE_MAIN_TURNS + 1);
    expect(playerOne?.bestMovePct).toBeCloseTo(BEST_MOVE_PCT_ACROSS_ROUNDS, 6);
    expect(playerOne?.avgRegret).toBeCloseTo((KS_TO_2C_POINT_GAP + KS_TO_6D_POINT_GAP) / 3, 6);
    expect(playerOne?.missedWinningShows).toBe(MAIN_ROUND_MISSED_WINS + SINGLE_ROUND_MISSED_WINS);
    expect(playerOne?.luck).toBeCloseTo(PLAYER_ONE_LUCK_IN_MAIN, 6);
  });

  it('counts a round won for the lowest score and shares it when tied', () => {
    const tiedRound = withScores(singleShowRoundDoc(), { [PLAYER_ONE]: 0, [PLAYER_TWO]: 0 });
    const lowerForPlayerTwo = withScores(singleShowRoundDoc(), {
      [PLAYER_ONE]: 5,
      [PLAYER_TWO]: 0,
    });
    const unscoredForPlayerOne = withScores(singleShowRoundDoc(), {
      [PLAYER_ONE]: null,
      [PLAYER_TWO]: 4,
    });

    const totals = matchMoveQuality([tiedRound, lowerForPlayerTwo, unscoredForPlayerOne]);

    expect(entryFor(totals, PLAYER_ONE)?.roundsWon).toBe(1);
    expect(entryFor(totals, PLAYER_TWO)?.roundsWon).toBe(3);
  });

  it('does not count rounds won in cancelled rounds', () => {
    const cancelledRound = asCancelled(
      withScores(singleShowRoundDoc(), { [PLAYER_ONE]: 0, [PLAYER_TWO]: 9 })
    );

    expect(entryFor(matchMoveQuality([cancelledRound]), PLAYER_ONE)?.roundsWon).toBe(0);
  });

  it('counts wrong shows against the player who showed', () => {
    const wrongShow = withShowCorrectness(singleShowRoundDoc(), false);
    const correctShow = withShowCorrectness(mainRoundDoc(), true);

    const totals = matchMoveQuality([wrongShow, correctShow]);

    expect(entryFor(totals, PLAYER_ONE)?.wrongShows).toBe(1);
    expect(entryFor(totals, PLAYER_TWO)?.wrongShows).toBe(0);
  });
});
