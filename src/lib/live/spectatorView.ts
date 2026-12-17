import type { AnyLiveGameEngine } from './engine';

export const UPCOMING_DECK_CARDS = 5;

export interface LiveViewer {
  userId: string;
  isDesignatedSpectator: boolean;
  spectatorsSeeHands: boolean;
}

export type LiveViewKind = 'spectator' | 'player';

export function chooseViewKind({
  isDesignatedSpectator,
  spectatorsSeeHands,
}: Pick<LiveViewer, 'isDesignatedSpectator' | 'spectatorsSeeHands'>): LiveViewKind {
  return isDesignatedSpectator && spectatorsSeeHands ? 'spectator' : 'player';
}

export function seatHandsOf(
  seats: readonly string[],
  handOf: (playerId: string) => readonly string[]
): Record<string, string[]> {
  return Object.fromEntries(seats.map((playerId) => [playerId, [...handOf(playerId)]]));
}

export function upcomingCardsOf(closedDeckInDrawOrder: readonly string[]): string[] {
  return closedDeckInDrawOrder.slice(0, UPCOMING_DECK_CARDS);
}

export function tableViewFor(engine: AnyLiveGameEngine, table: unknown, viewer: LiveViewer): unknown {
  if (chooseViewKind(viewer) === 'spectator' && engine.viewForSpectator) {
    return engine.viewForSpectator(table);
  }
  return engine.viewForPlayer(table, viewer.userId);
}
