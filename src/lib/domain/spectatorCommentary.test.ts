import { describe, expect, it } from 'vitest';
import { buildShoe } from '@/lib/cards/showdownCards';
import type { OnlineShowdownRound } from '@/lib/db/collections';
import { buildRoundHistory } from './onlineShowdownHistory';
import {
  applyPutDown,
  publicEvent,
  startRound,
  tableViewForPlayer,
  type OnlineTableView,
  type PublicTableEvent,
  type ShowdownTable,
} from './onlineShowdown';
import { moveQualityForRound } from './moveQuality';
import {
  BEST_MOVE_LABEL,
  commentaryTableFor,
  DISCARD_CARD_STAGGER_SECONDS,
  DRAW_FLIGHT_DELAY_SECONDS,
  hasSpectatorHands,
  latestPutDownRating,
  moveRatingLabelFor,
  putDownFlightPlans,
  runningTotalOf,
  tableEventKeyOf,
  WEAKER_MOVE_LABEL,
  type CommentaryTableView,
  type FlightPoints,
  type SpectatorHands,
} from './spectatorCommentary';

const MATCH_ID = 'match-commentary';
const DEAL_NUMBER = 4;
const NOW = new Date('2026-12-10T10:00:00Z');
const PLAYER_ONE = 'p1';
const PLAYER_TWO = 'p2';
const SEATS = [PLAYER_ONE, PLAYER_TWO];
const SECOND_SEAT_INDEX = 1;
const SPECTATOR_HANDS = { p1: ['AS.0', '5H.0'], p2: ['KD.0', 'X1.0'] };
const UPCOMING = ['2C.0', '3D.0'];
const JOKER_K_HAND = ['AS.0', '5H.0', 'KD.0', 'X1.0'];
const JOKER_K_TOTAL = 6;
const JOKER_A_TOTAL = 15;
const WEAKER_REGRET = 2.6;
const WEAKER_ROUNDED_POINTS = 3;
const SMALL_REGRET = 0.6;
const SMALL_REGRET_POINTS = 1;
const BEST_REGRET = 0.2;
const MINUS = '−';

const SPECTATOR_TABLE_FIELDS: SpectatorHands = {
  allHands: SPECTATOR_HANDS,
  upcomingCards: UPCOMING,
};

function playerViewOf(table: ShowdownTable): OnlineTableView {
  return tableViewForPlayer(table, null);
}

function viewWith(extra: Partial<SpectatorHands>): CommentaryTableView {
  return { ...playerViewOf(freshTable()), ...extra };
}

function eventOf(overrides: Partial<PublicTableEvent>): PublicTableEvent {
  return {
    seq: 1,
    kind: 'put-down',
    playerId: PLAYER_ONE,
    lap: 1,
    discard: ['AS.0'],
    discardKind: 'single',
    matchedOpenCard: false,
    pick: null,
    pickedOpenCard: null,
    skippedPlayerId: null,
    pickTwoPlayerId: null,
    penaltyCardCount: 0,
    reshuffled: false,
    ...overrides,
  } as PublicTableEvent;
}

function lastEventOf(table: ShowdownTable): PublicTableEvent {
  return publicEvent(table.log[table.log.length - 1]);
}

function freshTable(): ShowdownTable {
  return startRound({
    round: 1,
    dealNumber: DEAL_NUMBER,
    decks: 1,
    seats: SEATS,
    shuffledDeck: buildShoe(1),
  });
}

function playedRoundWithTwoPutDowns(): { table: ShowdownTable; history: OnlineShowdownRound } {
  let table = freshTable();
  const firstCard = table.hands[PLAYER_ONE][0];
  table = applyPutDown(table, PLAYER_ONE, { discard: [firstCard], pick: 'closed' }, () => 0);
  const secondCard = table.hands[PLAYER_TWO][0];
  table = applyPutDown(table, PLAYER_TWO, { discard: [secondCard], pick: 'closed' }, () => 0);
  const history = buildRoundHistory({
    matchId: MATCH_ID,
    dealNumber: DEAL_NUMBER,
    table,
    outcome: 'show',
    now: NOW,
  });
  return { table, history };
}

const POINTS: FlightPoints = {
  seat: { x: 10, y: 20 },
  pile: { x: 100, y: 200 },
  deck: { x: 300, y: 400 },
};

describe('commentaryTableFor', () => {
  const spectatorView = viewWith(SPECTATOR_TABLE_FIELDS);

  it('gives the commentary table to a designated spectator when the flag is on and hands are present', () => {
    expect(commentaryTableFor({ spectatorsSeeHands: true, table: spectatorView }, false)).toBe(
      spectatorView
    );
  });

  it('keeps the normal table when the flag is off', () => {
    expect(
      commentaryTableFor({ spectatorsSeeHands: false, table: spectatorView }, false)
    ).toBeNull();
  });

  it('keeps the normal table for a seated player', () => {
    expect(commentaryTableFor({ spectatorsSeeHands: true, table: spectatorView }, true)).toBeNull();
  });

  it('keeps the normal table when the view carries no hands', () => {
    const playerView = playerViewOf(freshTable());
    expect(commentaryTableFor({ spectatorsSeeHands: true, table: playerView }, false)).toBeNull();
  });

  it('keeps the normal table when there is no table yet', () => {
    expect(commentaryTableFor({ spectatorsSeeHands: true, table: null }, false)).toBeNull();
  });
});

describe('hasSpectatorHands', () => {
  it('requires both allHands and upcomingCards', () => {
    expect(hasSpectatorHands(viewWith({ allHands: SPECTATOR_HANDS }))).toBe(false);
    expect(hasSpectatorHands(viewWith({ upcomingCards: UPCOMING }))).toBe(false);
    expect(hasSpectatorHands(viewWith(SPECTATOR_TABLE_FIELDS))).toBe(true);
  });
});

describe('runningTotalOf', () => {
  it('counts the joker rank as zero and printed jokers as zero', () => {
    expect(runningTotalOf(JOKER_K_HAND, 'K')).toBe(JOKER_K_TOTAL);
  });

  it('applies whichever rank is the joker', () => {
    expect(runningTotalOf(JOKER_K_HAND, 'A')).toBe(JOKER_A_TOTAL);
  });
});

describe('moveRatingLabelFor', () => {
  it('has no label without a turn', () => {
    expect(moveRatingLabelFor(null)).toBeNull();
  });

  it('labels a move within the tolerance as the best move', () => {
    expect(moveRatingLabelFor({ isBestMove: true, regret: BEST_REGRET })).toEqual({
      tone: 'best',
      text: BEST_MOVE_LABEL,
    });
  });

  it('labels a weaker move with its rounded regret', () => {
    expect(moveRatingLabelFor({ isBestMove: false, regret: WEAKER_REGRET })).toEqual({
      tone: 'weaker',
      text: `${WEAKER_MOVE_LABEL}: ${MINUS}${WEAKER_ROUNDED_POINTS}`,
    });
  });

  it('rounds a small weaker regret to at least one point', () => {
    expect(moveRatingLabelFor({ isBestMove: false, regret: SMALL_REGRET })?.text).toBe(
      `${WEAKER_MOVE_LABEL}: ${MINUS}${SMALL_REGRET_POINTS}`
    );
  });
});

describe('latestPutDownRating', () => {
  it('has no rating for a missing or non put-down event', () => {
    const { history } = playedRoundWithTwoPutDowns();
    expect(latestPutDownRating([history], DEAL_NUMBER, null)).toBeNull();
    expect(latestPutDownRating([history], DEAL_NUMBER, eventOf({ kind: 'show' }))).toBeNull();
  });

  it('has no rating when the current round has no history', () => {
    const { table } = playedRoundWithTwoPutDowns();
    expect(latestPutDownRating([], DEAL_NUMBER, lastEventOf(table))).toBeNull();
  });

  it('rates the put-down at its turn, the one after the event before it', () => {
    const { table, history } = playedRoundWithTwoPutDowns();
    const quality = moveQualityForRound(history);
    const latestTurn = quality?.turns.find((turn) => turn.turnIndex === 1);
    expect(latestTurn?.seat).toBe(SECOND_SEAT_INDEX);
    expect(latestPutDownRating([history], DEAL_NUMBER, lastEventOf(table))).toEqual(
      moveRatingLabelFor(latestTurn ?? null)
    );
  });

  it('ignores rounds from other deals', () => {
    const { table, history } = playedRoundWithTwoPutDowns();
    expect(latestPutDownRating([history], DEAL_NUMBER + 1, lastEventOf(table))).toBeNull();
  });
});

describe('tableEventKeyOf', () => {
  it('has no key before any event', () => {
    expect(tableEventKeyOf({ dealNumber: DEAL_NUMBER, lastEvent: null })).toBeNull();
  });

  it('keys an event by its deal and sequence number', () => {
    expect(tableEventKeyOf({ dealNumber: 3, lastEvent: eventOf({ seq: 7 }) })).toBe('3:7');
  });
});

describe('putDownFlightPlans', () => {
  it('plans no flight for a show', () => {
    expect(putDownFlightPlans(eventOf({ kind: 'show' }), POINTS)).toEqual([]);
  });

  it('flies each discard from the seat to the pile, one after another', () => {
    const plans = putDownFlightPlans(eventOf({ discard: ['AS.0', '2S.0'], pick: null }), POINTS);
    expect(plans).toEqual([
      { code: 'AS.0', from: POINTS.seat, to: POINTS.pile, delaySeconds: 0 },
      {
        code: '2S.0',
        from: POINTS.seat,
        to: POINTS.pile,
        delaySeconds: DISCARD_CARD_STAGGER_SECONDS,
      },
    ]);
  });

  it('adds a face-down draw from the deck to the seat after a closed pick', () => {
    const plans = putDownFlightPlans(eventOf({ discard: ['AS.0'], pick: 'closed' }), POINTS);
    expect(plans).toHaveLength(2);
    expect(plans[1]).toEqual({
      code: null,
      from: POINTS.deck,
      to: POINTS.seat,
      delaySeconds: DRAW_FLIGHT_DELAY_SECONDS,
    });
  });

  it('adds no draw after an open pick', () => {
    const plans = putDownFlightPlans(eventOf({ discard: ['AS.0'], pick: 'open' }), POINTS);
    expect(plans).toHaveLength(1);
  });
});
