import { showdownCardLabel } from '@/lib/cards/showdownCards';
import type { PublicTableEvent } from './onlineShowdown';

export type NameOf = (playerId: string) => string;

export type TableEventTone = 'info' | 'skip' | 'pick-two' | 'show';

export interface TableEventCopy {
  tone: TableEventTone;
  message: string;
}

const YOU = 'You';

function displayName(playerId: string, viewerId: string | null, nameOf: NameOf): string {
  return playerId === viewerId ? YOU : nameOf(playerId);
}

function conjugate(subject: string, youForm: string, otherForm: string): string {
  return subject === YOU ? youForm : otherForm;
}

function cardsLabel(cards: string[]): string {
  return cards.map(showdownCardLabel).join(' ');
}

function pickTakenPhrase(event: PublicTableEvent): string | null {
  if (event.pick === 'open' && event.pickedOpenCard)
    return `took ${showdownCardLabel(event.pickedOpenCard)}`;
  if (event.pick === 'closed')
    return event.reshuffled ? 'drew from a reshuffled deck' : 'drew from the deck';
  return null;
}

function pickPhrase(event: PublicTableEvent): string {
  const takenPhrase = pickTakenPhrase(event);
  if (!event.matchedOpenCard) return takenPhrase ?? 'had nothing to pick';
  return takenPhrase ? `matched the open card and ${takenPhrase}` : 'matched the open card';
}

export function describeTableEvent(
  event: PublicTableEvent,
  viewerId: string | null,
  nameOf: NameOf
): TableEventCopy {
  const actor = displayName(event.playerId, viewerId, nameOf);
  if (event.kind === 'show') return { tone: 'show', message: `${actor} called Show!` };

  const played = `${actor} put down ${cardsLabel(event.discard)} and ${pickPhrase(event)}`;
  if (event.pickTwoPlayerId) {
    const victim = displayName(event.pickTwoPlayerId, viewerId, nameOf);
    const takes = conjugate(victim, 'take', 'takes');
    const isSkipped = conjugate(victim, 'are', 'is');
    return {
      tone: 'pick-two',
      message: `${played}. ${victim} ${takes} ${event.penaltyCardCount} and ${isSkipped} skipped.`,
    };
  }
  if (event.skippedPlayerId) {
    const skipped = displayName(event.skippedPlayerId, viewerId, nameOf);
    return {
      tone: 'skip',
      message: `${played}. ${skipped} ${conjugate(skipped, 'are', 'is')} skipped.`,
    };
  }
  return { tone: 'info', message: `${played}.` };
}
