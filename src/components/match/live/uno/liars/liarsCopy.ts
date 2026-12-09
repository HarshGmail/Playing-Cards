import type { UnoEvent } from '@/lib/live/uno/core/types';
import { faceCardOf, isLiarsCardCode, isWildLiarsChallenge, plainCodeOf } from '@/lib/live/uno/liars/cards';
import type { UnoFace } from '../UnoCardFace';
import { describeUnoEvent, unoCardLabel, type UnoToastCopy } from '../unoCopy';

const LIARS_CARD_SUFFIX = ", Liar's Card";
const WILD_LIARS_CHALLENGE_FACE_LABEL = "Wild Liar's Challenge";
const WILD_LIARS_CHALLENGE_CENTRE = '?';

export function liarsFaceOf(code: string): UnoFace {
  if (isWildLiarsChallenge(code)) {
    return { code: 'W', centre: WILD_LIARS_CHALLENGE_CENTRE, label: WILD_LIARS_CHALLENGE_FACE_LABEL };
  }
  const plain = plainCodeOf(code);
  const liar = isLiarsCardCode(code);
  return { code: plain, liar, label: `${unoCardLabel(plain)}${liar ? LIARS_CARD_SUFFIX : ''}` };
}

export function claimLabelOf(claimCode: string): string {
  return unoCardLabel(claimCode);
}

export function isSevenClaim(claimCode: string): boolean {
  return faceCardOf(claimCode)?.value === 7;
}

export function describeLiarsEvent(
  event: UnoEvent,
  nameOf: (playerId: string) => string
): UnoToastCopy | null {
  const actor = nameOf(event.playerId);
  const other = event.otherPlayerId ? nameOf(event.otherPlayerId) : 'The next player';
  const effects = new Set(event.effects);
  if (effects.has('challenge-truth')) {
    return { message: `${actor} challenged and lost: the card was true, ${actor} draws 1`, tone: 'draw' };
  }
  if (effects.has('challenge-lie')) {
    return { message: `${other} was caught bluffing: takes the card back and draws 1`, tone: 'draw' };
  }
  if (effects.has('challenge-regular')) {
    return { message: `${other} played a Regular card face down: takes it back and draws 6`, tone: 'draw' };
  }
  if (effects.has('face-down')) return { message: `${actor} played a card face down`, tone: 'info' };
  if (effects.has('claim-stood')) return { message: 'Nobody challenged: the claim stands', tone: 'info' };
  if (effects.has('hands-passed')) return { message: 'Everyone passes their hand on', tone: 'skip' };
  if (effects.has('hands-swapped')) return { message: `${actor} swapped hands with ${other}`, tone: 'skip' };
  if (effects.has('wild-challenge')) {
    return { message: `${actor} played Wild Liar's Challenge`, tone: 'info' };
  }
  if (effects.has('wild-challenge-answered')) return { message: `${actor} put a card face down`, tone: 'info' };
  if (effects.has('wild-challenge-caught')) {
    return { message: `${other} was caught: takes the card back and draws 1`, tone: 'draw' };
  }
  if (effects.has('wild-challenge-truth')) {
    return { message: `${other} told the truth. The reveals stop`, tone: 'info' };
  }
  return describeUnoEvent(event, nameOf);
}
