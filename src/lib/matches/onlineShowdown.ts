import {
  startRound,
  type OnlineTableView,
  type PutDownMove,
  type ShowdownReveal,
  type ShowdownRevealInsight,
  type ShowdownTable,
} from '@/lib/domain/onlineShowdown';
import { buildRoundHistory } from '@/lib/domain/onlineShowdownHistory';
import { dealOdds, oddsSeedFor } from '@/lib/domain/roundOdds';
import { roundLuckFromReplay } from '@/lib/domain/roundLuck';
import { roundVerdict, uniqueLowestSeat } from '@/lib/domain/roundVerdict';
import type { LiveGameView } from '@/lib/live/engine';
import { LEAST_SHOWDOWN_LIVE_STORE } from '@/lib/live/registry';
import {
  annotateRevealedRound,
  cancelLiveRound,
  dealLiveRound,
  dismissCoachStep,
  endLiveDemo,
  playLiveMove,
  pollLiveGame,
  skipLiveDemo,
  startLiveDemo,
  type LivePollInput,
  type LiveRequest,
} from '@/lib/live/service';
import { logError } from '@/lib/logger';

export type OnlineShowdownGameView = LiveGameView<OnlineTableView>;

export type OnlinePollResult =
  | { unchanged: true; version: number }
  | { unchanged: false; game: OnlineShowdownGameView };

interface TableAction {
  matchId: string;
  userId: string;
  expectedVersion: number;
}

const store = LEAST_SHOWDOWN_LIVE_STORE;

export function pollOnlineGame(input: LivePollInput): Promise<OnlinePollResult> {
  return pollLiveGame(store, input) as Promise<OnlinePollResult>;
}

export function dealOnlineRound(input: TableAction): Promise<OnlineShowdownGameView> {
  return dealLiveRound(store, input) as Promise<OnlineShowdownGameView>;
}

export function playOnlineTurn({
  move,
  ...request
}: TableAction & { move: PutDownMove }): Promise<OnlineShowdownGameView> {
  return playLiveMove(store, {
    ...request,
    move: { type: 'put-down', discard: move.discard, pick: move.pick },
  }) as Promise<OnlineShowdownGameView>;
}

const ROUND_INSIGHT_LOG_LABEL = 'online-round-insight';

function roundInsightFor(
  matchId: string,
  table: ShowdownTable,
  reveal: ShowdownReveal
): ShowdownRevealInsight {
  const dealtTable = startRound({
    round: table.round,
    dealNumber: table.dealNumber,
    decks: table.decks,
    seats: table.seats,
    shuffledDeck: table.shuffledDeck,
  });
  const odds = dealOdds({ table: dealtTable, seed: oddsSeedFor(matchId, table.dealNumber) });
  const history = buildRoundHistory({
    matchId,
    dealNumber: table.dealNumber,
    table,
    outcome: 'show',
    now: new Date(),
  });
  const winnerSeat = uniqueLowestSeat(table.seats.map((playerId) => reveal.scores[playerId]));
  return {
    winChancePct: odds.seats.map((seat) => seat.winPct),
    luck: roundLuckFromReplay(history).seats,
    verdict:
      winnerSeat === null
        ? null
        : roundVerdict({
            seats: odds.seats,
            winnerSeat,
            totalsAtShow: table.seats.map((playerId) => reveal.totals[playerId]),
          }),
  };
}

function withRoundInsight(matchId: string, table: unknown): unknown {
  const showdown = table as ShowdownTable;
  if (!showdown.reveal) return table;
  try {
    return {
      ...showdown,
      reveal: { ...showdown.reveal, insight: roundInsightFor(matchId, showdown, showdown.reveal) },
    };
  } catch (err) {
    logError(ROUND_INSIGHT_LOG_LABEL, err);
    return table;
  }
}

export async function showOnline(request: TableAction): Promise<OnlineShowdownGameView> {
  const revealed = (await playLiveMove(store, {
    ...request,
    move: { type: 'show' },
  })) as OnlineShowdownGameView;
  try {
    return (await annotateRevealedRound(store, request, (table) =>
      withRoundInsight(request.matchId, table)
    )) as OnlineShowdownGameView;
  } catch (err) {
    logError(ROUND_INSIGHT_LOG_LABEL, err);
    return revealed;
  }
}

export function cancelOnlineRound(request: TableAction): Promise<OnlineShowdownGameView> {
  return cancelLiveRound(store, request) as Promise<OnlineShowdownGameView>;
}

export function startOnlineDemo(request: LiveRequest): Promise<OnlineShowdownGameView> {
  return startLiveDemo(store, request) as Promise<OnlineShowdownGameView>;
}

export function skipOnlineDemo(request: LiveRequest): Promise<OnlineShowdownGameView> {
  return skipLiveDemo(store, request) as Promise<OnlineShowdownGameView>;
}

export function endOnlineDemo(request: LiveRequest): Promise<OnlineShowdownGameView> {
  return endLiveDemo(store, request) as Promise<OnlineShowdownGameView>;
}

export function dismissOnlineCoach(
  request: LiveRequest & { stepId: string }
): Promise<OnlineShowdownGameView> {
  return dismissCoachStep(store, request) as Promise<OnlineShowdownGameView>;
}
