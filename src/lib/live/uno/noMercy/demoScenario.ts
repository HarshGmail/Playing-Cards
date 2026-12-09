import type { LiveCoachStep, LiveDemoScenario } from '../../engine';
import { buildNoMercyDeck } from './deck';
import { NO_MERCY_HAND_SIZE } from './rules';

const MIN_DEMO_PLAYERS = 2;
const MAX_DEMO_PLAYERS = 6;
const DEMO_DECK_COUNT = 1;
const FIRST_SEAT_INDEX = 0;
const SECOND_SEAT_INDEX = 1;

const SCRIPTED_HANDS = [
  ['R7', 'R0', 'RA', 'R4', 'R6', 'Y2', 'G9'],
  ['RE', 'WC', 'BD', 'W6', 'B5', 'Y8', 'G3'],
];
const SCRIPTED_OPEN_CARD = 'R3';
const SCRIPTED_DRAWS = ['YF', 'W10', 'G1', 'B1'];

function withoutCards(deck: string[], codes: string[]): string[] {
  return codes.reduce((remaining, code) => {
    const index = remaining.indexOf(code);
    if (index < 0) throw new Error(`The demo deck has no ${code} to script`);
    return [...remaining.slice(0, index), ...remaining.slice(index + 1)];
  }, deck);
}

function fillerHandsFor(playerCount: number, filler: string[]): string[][] {
  const fillerSeats = Math.max(0, playerCount - SCRIPTED_HANDS.length);
  return Array.from({ length: fillerSeats }, (_, index) =>
    filler.slice(index * NO_MERCY_HAND_SIZE, (index + 1) * NO_MERCY_HAND_SIZE)
  );
}

export function noMercyDemoDeckOrder(playerCount: number): string[] {
  const scripted = [...SCRIPTED_HANDS.flat(), SCRIPTED_OPEN_CARD, ...SCRIPTED_DRAWS];
  const filler = withoutCards(buildNoMercyDeck(), scripted);
  const fillerHands = fillerHandsFor(playerCount, filler);
  const hands = [...SCRIPTED_HANDS, ...fillerHands].slice(0, playerCount);
  const dealt = Array.from({ length: NO_MERCY_HAND_SIZE }, (_, position) =>
    hands.map((hand) => hand[position])
  ).flat();
  const unusedFiller = filler.slice(fillerHands.flat().length);
  return [...dealt, SCRIPTED_OPEN_CARD, ...SCRIPTED_DRAWS, ...unusedFiller];
}

function coachStepsFor(firstPlayerId: string): LiveCoachStep[] {
  return [
    {
      id: 'goal',
      trigger: 'start',
      title: 'Your goal',
      body: 'Get rid of every card. There are two ways to win: play your last card, or knock every other player out with the Mercy rule until you are the last one left.',
    },
    {
      id: 'match',
      trigger: 'start',
      forPlayer: firstPlayerId,
      title: 'Match the open card',
      body: 'Play a card that matches the open card by colour, number or symbol. Try the red 7: it matches the red 3, and a 7 swaps hands.',
    },
    {
      id: 'seven-swap',
      trigger: 'event:seven-swap',
      title: '7: swap hands',
      body: 'A 7 makes you swap hands with a player you choose. You picked the other player, so your hands traded.',
    },
    {
      id: 'zero-pass',
      trigger: 'event:zero-pass',
      title: '0: pass every hand',
      body: 'A 0 passes every hand one place in the direction of play. With two players that trades the hands back.',
    },
    {
      id: 'discard-all',
      trigger: 'event:discard-all',
      title: 'Discard All',
      body: 'Discard All tucks every card of its colour out of your hand, under it. Those cards stay out of play until the next reshuffle.',
    },
    {
      id: 'skip-everyone',
      trigger: 'event:skip-everyone',
      title: 'Skip Everyone',
      body: 'Skip Everyone skips every other player, so you take another turn straight away.',
    },
    {
      id: 'roulette',
      trigger: 'event:wild-color-roulette',
      title: 'Wild Color Roulette',
      body: 'The next player names a colour. Then they turn cards over from the draw pile until one matches. They keep every card turned over and lose their turn.',
    },
    {
      id: 'roulette-hit',
      trigger: 'event:roulette-hit',
      title: 'Roulette hit',
      body: 'They named blue and turned over a blue card. Everything they turned over is theirs now, and the turn moves on.',
    },
    {
      id: 'stack',
      trigger: 'event:stacked',
      title: 'Stacking',
      body: 'You can answer a Draw card with a Draw card of equal or higher value. The penalty adds up, and the next player must draw it all or stack again.',
    },
    {
      id: 'mercy',
      trigger: 'event:eliminated',
      title: 'The Mercy rule',
      body: 'Holding 25 or more cards knocks you out. Your hand is set aside, and the last player who is not out wins the round. Demo rounds are never recorded.',
    },
  ];
}

export function noMercyDemoScenario(playerIds: string[]): LiveDemoScenario | null {
  if (playerIds.length < MIN_DEMO_PLAYERS || playerIds.length > MAX_DEMO_PLAYERS) return null;
  return {
    decks: DEMO_DECK_COUNT,
    deckOrder: noMercyDemoDeckOrder(playerIds.length),
    coachSteps: coachStepsFor(playerIds[FIRST_SEAT_INDEX]),
  };
}
