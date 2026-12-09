import { showdownCardLabel, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import type { LeastCountEvent } from '@/lib/live/leastCount/table';

export type NameOf = (playerId: string) => string;

const YOU = 'You';
const RESHUFFLE_NOTE = ' The discards went back into the deck.';

function cardsLabel(cards: ShowdownCardCode[]): string {
  return cards.map(showdownCardLabel).join(' ');
}

function actorOf(event: LeastCountEvent, viewerId: string | null, nameOf: NameOf): string {
  return event.playerId === viewerId ? YOU : nameOf(event.playerId);
}

function drawCopy(event: LeastCountEvent, actor: string): string {
  const reshuffle = event.reshuffled ? RESHUFFLE_NOTE : '';
  if (event.drawnFrom === 'open' && event.pickedOpenCard) {
    return `${actor} drew ${showdownCardLabel(event.pickedOpenCard)} from the open pile.${reshuffle}`;
  }
  return `${actor} drew from the deck.${reshuffle}`;
}

export function describeLeastCountEvent(
  event: LeastCountEvent,
  viewerId: string | null,
  nameOf: NameOf
): string | null {
  const actor = actorOf(event, viewerId, nameOf);
  switch (event.kind) {
    case 'draw':
      return drawCopy(event, actor);
    case 'lay':
      return event.laidRun
        ? `${actor} laid ${cardsLabel(event.laidRun)} as a pure sequence.`
        : null;
    case 'discard':
      return event.discarded ? `${actor} discarded ${showdownCardLabel(event.discarded)}.` : null;
    case 'show':
      return null;
  }
}
