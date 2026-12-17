import { z } from 'zod';
import { buildShoe } from '@/lib/cards/showdownCards';
import { fisherYatesShuffle } from '@/lib/cards/shuffle';
import {
  applyPutDown,
  applyShow,
  cardsNeededFor,
  IllegalTableActionError,
  roundScoresFromReveal,
  startRound as startShowdownRound,
  tableViewForPlayer,
  tableViewForSpectator,
  type OnlineTableView,
  type ShowdownTable,
} from '@/lib/domain/onlineShowdown';
import { cardCodeSchema, MAX_CARDS_PUT_DOWN } from '@/lib/schemas/onlineShowdown';
import {
  IllegalLiveActionError,
  type LiveCoachTrigger,
  type LiveGameEngine,
  type LiveRoundStart,
} from '../engine';
import { leastShowdownCandidates } from './candidates';
import { leastShowdownDemoScenario } from './demoScenario';
import { LEAST_SHOWDOWN_LIVE_OPTIONS } from './options';
import { upcomingCardsOf } from '../spectatorView';

export const leastShowdownActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('put-down'),
    discard: z.array(cardCodeSchema).min(1).max(MAX_CARDS_PUT_DOWN),
    pick: z.enum(['open', 'closed']).nullable(),
  }),
  z.object({ type: z.literal('show') }),
]);

export type LeastShowdownAction = z.infer<typeof leastShowdownActionSchema>;

const NOT_ENOUGH_CARDS_MESSAGE = 'Not enough cards for this many players. Add a deck in match settings.';

function translatingDomainErrors<T>(action: () => T): T {
  try {
    return action();
  } catch (err) {
    if (err instanceof IllegalTableActionError) {
      throw new IllegalLiveActionError(err.code, err.message);
    }
    throw err;
  }
}

function startShowdown(input: LiveRoundStart): ShowdownTable {
  const shuffledDeck = input.deckOrder
    ? [...input.deckOrder]
    : fisherYatesShuffle(buildShoe(input.decks), input.randomBelow);
  if (shuffledDeck.length < cardsNeededFor(input.seats.length)) {
    throw new IllegalLiveActionError('NOT_ENOUGH_CARDS', NOT_ENOUGH_CARDS_MESSAGE);
  }
  return translatingDomainErrors(() =>
    startShowdownRound({
      round: input.round,
      dealNumber: input.dealNumber,
      decks: input.decks,
      seats: input.seats,
      shuffledDeck,
    })
  );
}

function coachTriggersOf(table: ShowdownTable): LiveCoachTrigger[] {
  const triggers: LiveCoachTrigger[] = [];
  if (table.moveCount === 0 && !table.reveal) triggers.push('start');
  if (!table.reveal) triggers.push(`turn-of:${table.turnSeat}`);
  const lastEvent = table.log[table.log.length - 1];
  if (!lastEvent) return triggers;
  triggers.push(`after-action:${lastEvent.kind}`);
  if (lastEvent.skippedPlayerId) triggers.push('event:skip');
  if (lastEvent.pickTwoPlayerId) triggers.push('event:pick-two');
  if (lastEvent.matchedOpenCard) triggers.push('event:matched');
  if (lastEvent.reshuffled) triggers.push('event:reshuffle');
  return triggers;
}

export const leastShowdownEngine: LiveGameEngine<
  ShowdownTable,
  LeastShowdownAction,
  OnlineTableView
> = {
  key: 'least-showdown',
  options: LEAST_SHOWDOWN_LIVE_OPTIONS,
  actionSchema: leastShowdownActionSchema,
  startRound: startShowdown,
  viewForSpectator: (table) => ({
    ...tableViewForSpectator(table),
    upcomingCards: upcomingCardsOf(table.closedDeck),
  }),
  applyAction(table, playerId, action, randomBelow) {
    return translatingDomainErrors(() =>
      action.type === 'show'
        ? applyShow(table, playerId)
        : applyPutDown(table, playerId, { discard: action.discard, pick: action.pick }, randomBelow)
    );
  },
  viewForPlayer: (table, viewerId) => tableViewForPlayer(table, viewerId),
  isRoundOver: (table) => table.reveal !== null,
  roundScores(table) {
    if (!table.reveal) return null;
    return {
      enteredBy: table.reveal.showerId,
      entries: roundScoresFromReveal(table.seats, table.reveal),
    };
  },
  activeCoachTriggers: coachTriggersOf,
  demoScenario: leastShowdownDemoScenario,
  candidateActions: leastShowdownCandidates,
};
