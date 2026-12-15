import { expandCompactCards } from '@/lib/cards/compactCards';
import { isSevenOfHearts, rankOf } from '@/lib/cards/showdownCards';
import { classifyDiscard, discardMatchesOpenCard } from './onlineShowdown';
import { replayRound, type ReplayableRound, type ReplayedMoveState } from './onlineShowdownHistory';

export interface LuckCounts {
  freeMatchesReceived: number;
  forcedDraws: number;
  freeMatchesMissed: number;
}

export interface SeatLuck extends LuckCounts {
  seat: number;
}

export interface RoundLuck {
  seats: SeatLuck[];
  totals: LuckCounts;
}

const NO_LUCK: LuckCounts = { freeMatchesReceived: 0, forcedDraws: 0, freeMatchesMissed: 0 };
const SHOW_PICK = 'show';
const NO_PICK = 'none';
const CLOSED_PICK = 'closed';
const DUPLICATE_INDEX_SEPARATOR = '.';

function addLuck(first: LuckCounts, second: LuckCounts): LuckCounts {
  return {
    freeMatchesReceived: first.freeMatchesReceived + second.freeMatchesReceived,
    forcedDraws: first.forcedDraws + second.forcedDraws,
    freeMatchesMissed: first.freeMatchesMissed + second.freeMatchesMissed,
  };
}

function putDownMatches(downCompact: string, openCard: string | null): boolean {
  if (openCard === null || downCompact.length === 0) return false;
  const indexedCards = expandCompactCards(downCompact).map(
    (card, index) => `${card}${DUPLICATE_INDEX_SEPARATOR}${index}`
  );
  const discard = classifyDiscard(indexedCards);
  return discard !== null && discardMatchesOpenCard(discard, openCard);
}

function isFreeMatchReceived(
  state: ReplayedMoveState,
  previous: ReplayedMoveState | null
): boolean {
  return (
    previous !== null &&
    previous.seat !== state.seat &&
    state.pick === NO_PICK &&
    putDownMatches(state.down, state.open)
  );
}

function isForcedDraw(state: ReplayedMoveState): boolean {
  return state.pick === CLOSED_PICK && state.open !== null && isSevenOfHearts(state.open);
}

function isFreeMatchMissed(state: ReplayedMoveState): boolean {
  if (state.open === null) return false;
  const openRank = rankOf(state.open);
  const heldMatchesOpen = expandCompactCards(state.held).some((card) => rankOf(card) === openRank);
  return heldMatchesOpen && !putDownMatches(state.down, state.open);
}

function luckOfTurn(state: ReplayedMoveState, previous: ReplayedMoveState | null): LuckCounts {
  return {
    freeMatchesReceived: isFreeMatchReceived(state, previous) ? 1 : 0,
    forcedDraws: isForcedDraw(state) ? 1 : 0,
    freeMatchesMissed: isFreeMatchMissed(state) ? 1 : 0,
  };
}

export function roundLuckFromReplay(replay: ReplayableRound): RoundLuck {
  const states = replayRound(replay);
  const seatLuck = replay.players.map((_, seat) => ({ seat, ...NO_LUCK }));
  states.forEach((state, index) => {
    if (state.pick === SHOW_PICK) return;
    const previous = index > 0 ? states[index - 1] : null;
    const entry = seatLuck[state.seat];
    Object.assign(entry, addLuck(entry, luckOfTurn(state, previous)));
  });
  return {
    seats: seatLuck,
    totals: seatLuck.reduce<LuckCounts>((sum, seat) => addLuck(sum, seat), NO_LUCK),
  };
}
