import type { LiveCoachStep, LiveDemoScenario } from '../../engine';
import { LIARS_HAND_SIZE, buildLiarsDeck } from './deck';

const MIN_DEMO_PLAYERS = 2;
const MAX_DEMO_PLAYERS = 6;
const DEMO_DECK_COUNT = 1;

const ALICE_HAND = ['LR9', 'R1', 'LG3', 'G7', 'G0', 'G5', 'G2'];
const BOB_HAND = ['LY2', 'LBD', 'WL', 'G9', 'G1', 'Y4', 'Y3'];
const SCRIPTED_OPEN_CARD = 'R4';
const SCRIPTED_DRAWS = ['Y5', 'Y8', 'G3', 'B1'];

function withoutCards(deck: string[], codes: string[]): string[] {
  return codes.reduce((remaining, code) => {
    const index = remaining.indexOf(code);
    if (index < 0) throw new Error(`The demo deck has no ${code} to script`);
    return [...remaining.slice(0, index), ...remaining.slice(index + 1)];
  }, deck);
}

function fillerHandsFor(playerCount: number, filler: string[]): string[][] {
  const fillerSeats = Math.max(0, playerCount - 2);
  return Array.from({ length: fillerSeats }, (_, index) =>
    filler.slice(index * LIARS_HAND_SIZE, (index + 1) * LIARS_HAND_SIZE)
  );
}

export function liarsDemoDeckOrder(playerCount: number): string[] {
  const scripted = [
    ...ALICE_HAND,
    ...BOB_HAND,
    SCRIPTED_OPEN_CARD,
    ...SCRIPTED_DRAWS,
  ];
  const filler = withoutCards(buildLiarsDeck(), scripted);
  const fillerHands = fillerHandsFor(playerCount, filler);
  const hands = [ALICE_HAND, BOB_HAND, ...fillerHands].slice(0, playerCount);
  const dealt = Array.from({ length: LIARS_HAND_SIZE }, (_, position) =>
    hands.map((hand) => hand[position])
  ).flat();
  const unusedFiller = filler.slice(fillerHands.flat().length);
  return [...dealt, SCRIPTED_OPEN_CARD, ...SCRIPTED_DRAWS, ...unusedFiller];
}

function coachSteps(): LiveCoachStep[] {
  return [
    {
      id: 'goal',
      trigger: 'start',
      title: 'Your goal',
      body: 'Get rid of all your cards first. Play a Regular card that matches the open card, or a Liar\'s Card face down with a claim.',
    },
    {
      id: 'face-down',
      trigger: 'event:face-down',
      title: "Liar's Cards go face down",
      body: 'Say what the card is: any card that would be a legal play here. Any other player may challenge before the next player acts.',
    },
    {
      id: 'challenge-truth',
      trigger: 'event:challenge-truth',
      title: 'The claim was true',
      body: 'A wrong challenge: the challenger draws 1, and the card still does what it claimed.',
    },
    {
      id: 'challenge-lie',
      trigger: 'event:challenge-lie',
      title: 'Caught bluffing',
      body: 'The bluffer takes the card back and draws 1. The claimed effect is cancelled.',
    },
    {
      id: 'face-up',
      trigger: 'event:matched-colour',
      title: 'Regular cards go face up',
      body: 'Regular cards are always played face up and must match by colour, number or symbol.',
    },
    {
      id: 'draw-two',
      trigger: 'event:draw-two',
      title: 'Draw Two',
      body: 'The next player draws 2 and misses their turn, unless they challenge. Draw Two cannot be stacked.',
    },
    {
      id: 'claim-stood',
      trigger: 'event:claim-stood',
      title: 'Nobody challenged',
      body: 'The claim stands. The card counts as what was claimed, including its action.',
    },
    {
      id: 'wild-challenge',
      trigger: 'event:wild-challenge',
      title: "Wild Liar's Challenge",
      body: 'Choose a colour. Every other player puts a card face down claiming that colour, then you reveal them one at a time.',
    },
    {
      id: 'wild-challenge-caught',
      trigger: 'event:wild-challenge-caught',
      title: 'A liar is caught',
      body: 'A caught liar takes the card back and draws 1. Reveals go on until someone tells the truth.',
    },
    {
      id: 'wild-challenge-truth',
      trigger: 'event:wild-challenge-truth',
      title: 'The truth ends the reveals',
      body: 'Truthful and unchecked cards go under the challenge. The chosen colour is now in play.',
    },
    {
      id: 'swap',
      trigger: 'event:hands-swapped',
      title: 'Seven: swap hands',
      body: 'You must swap hands with the player you choose.',
    },
    {
      id: 'pass',
      trigger: 'event:hands-passed',
      title: 'Zero: pass hands',
      body: 'Everyone passes their hand to the next player in the direction of play.',
    },
    {
      id: 'uno',
      trigger: 'event:uno',
      title: 'UNO',
      body: 'Tap the small UNO button before you play your second-to-last card. The button is small on purpose, so the call is easy to miss.',
    },
    {
      id: 'challenge-regular',
      trigger: 'event:challenge-regular',
      title: 'A Regular card face down',
      body: 'Only Liar\'s Cards go face down. A Regular card caught face down goes back to its player, who draws 6.',
    },
    {
      id: 'went-out',
      trigger: 'event:went-out',
      title: 'Going out',
      body: 'Going out on a bluff can still be challenged. Accept the win, or wait for a challenge, before the round ends.',
    },
  ];
}

export function liarsDemoScenario(playerIds: string[]): LiveDemoScenario | null {
  if (playerIds.length < MIN_DEMO_PLAYERS || playerIds.length > MAX_DEMO_PLAYERS) return null;
  return {
    decks: DEMO_DECK_COUNT,
    deckOrder: liarsDemoDeckOrder(playerIds.length),
    coachSteps: coachSteps(),
  };
}
