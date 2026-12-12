import { uniqueCandidates } from '../../candidates';
import { isWildKind, UNO_ALL_COLOURS, type UnoColour } from './cards';
import { activeCardOf, handOf } from './table';
import type { UnoAction, UnoTable } from './types';

const CARDS_LEFT_FOR_UNO = 1;

function playAction(card: string, colour: UnoColour | undefined, callsUno: boolean): UnoAction {
  return {
    type: 'play',
    card,
    ...(colour === undefined ? {} : { colour }),
    ...(callsUno ? { uno: true } : {}),
  };
}

function playsOf(table: UnoTable, hand: readonly string[], storedCode: string): UnoAction[] {
  const card = activeCardOf(table, storedCode);
  if (!card) return [];
  const colours: (UnoColour | undefined)[] = isWildKind(card.kind) ? [...UNO_ALL_COLOURS] : [undefined];
  const callOptions = hand.length - 1 === CARDS_LEFT_FOR_UNO ? [false, true] : [false];
  return colours.flatMap((colour) => callOptions.map((callsUno) => playAction(storedCode, colour, callsUno)));
}

export function unoCandidates(table: UnoTable, viewerId: string): UnoAction[] {
  const hand = handOf(table, viewerId);
  const plays = [...new Set(hand)].flatMap((storedCode) => playsOf(table, hand, storedCode));
  const fixedActions: UnoAction[] = [{ type: 'draw' }, { type: 'pass' }, { type: 'challenge' }, { type: 'catch' }];
  const colourChoices: UnoAction[] = UNO_ALL_COLOURS.map((colour) => ({ type: 'choose-colour', colour }));
  return uniqueCandidates<UnoAction>([...plays, ...fixedActions, ...colourChoices]);
}
