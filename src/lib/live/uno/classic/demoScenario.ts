import type { LiveCoachStep, LiveDemoScenario } from '../../engine';
import { buildClassicDeck, CLASSIC_HAND_SIZE } from './deck';

const MIN_DEMO_PLAYERS = 2;
const MAX_DEMO_PLAYERS = 6;
const DEMO_DECK_COUNT = 1;

const SCRIPTED_HANDS = [
  ['R9', 'BS', 'BR', 'BD', 'Y3', 'G1', 'R2'],
  ['B9', 'Y2', 'W', 'R1', 'B4', 'Y7', 'R8'],
];
const SCRIPTED_OPEN_CARD = 'R5';
const SCRIPTED_DRAWS = ['B5', 'Y9', 'W4', 'R3', 'B7', 'Y4', 'R9', 'R4', 'G3', 'B3'];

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
    filler.slice(index * CLASSIC_HAND_SIZE, (index + 1) * CLASSIC_HAND_SIZE)
  );
}

export function classicDemoDeckOrder(playerCount: number): string[] {
  const scripted = [...SCRIPTED_HANDS.flat(), SCRIPTED_OPEN_CARD, ...SCRIPTED_DRAWS];
  const filler = withoutCards(buildClassicDeck(), scripted);
  const fillerHands = fillerHandsFor(playerCount, filler);
  const hands = [...SCRIPTED_HANDS, ...fillerHands].slice(0, playerCount);
  const dealt = Array.from({ length: CLASSIC_HAND_SIZE }, (_, position) =>
    hands.map((hand) => hand[position])
  ).flat();
  const unusedFiller = filler.slice(fillerHands.flat().length);
  return [...dealt, SCRIPTED_OPEN_CARD, ...SCRIPTED_DRAWS, ...unusedFiller];
}

function coachStepsFor(firstPlayerId: string, secondPlayerId: string): LiveCoachStep[] {
  return [
    {
      id: 'goal',
      trigger: 'start',
      title: 'Your goal',
      body: 'Your goal: get rid of all your cards first. Match the open card by colour, number or symbol.',
    },
    {
      id: 'match-colour',
      trigger: 'turn-of:0',
      forPlayer: firstPlayerId,
      title: 'Match by colour',
      body: 'Play a card of the open colour. The red 9 matches the red 5.',
    },
    {
      id: 'match-number',
      trigger: 'event:matched-number',
      title: 'Match by number',
      body: 'The same number matches in any colour. The blue 9 matches the red 9.',
    },
    {
      id: 'skip',
      trigger: 'event:skip',
      title: 'Skip',
      body: "Skip takes the next player's turn away, so the same player goes again.",
    },
    {
      id: 'reverse',
      trigger: 'event:reverse',
      title: 'Reverse',
      body: 'Reverse changes the direction of play. With two players it works like a Skip.',
    },
    {
      id: 'draw-two',
      trigger: 'event:draw-two',
      title: 'Draw Two',
      body: 'The next player draws 2 and loses their turn. A Draw Two cannot be stacked: they must draw the 2.',
    },
    {
      id: 'drew-playable',
      trigger: 'event:drew-playable',
      title: "Can't match? Draw",
      body: 'Draw one card. If it can be played you may play it straight away, or pass.',
    },
    {
      id: 'wild',
      trigger: 'event:wild',
      title: 'Wild',
      body: 'A Wild goes on any card. You choose the colour that carries on.',
    },
    {
      id: 'wild-draw-four',
      trigger: 'event:wild-draw-four',
      forPlayer: secondPlayerId,
      title: 'Wild Draw Four and the challenge',
      body: 'The next player draws 4 and loses their turn. Play it only with no card of the open colour. Instead you may challenge: if it was played illegally, its player draws 4; if it was legal, you draw 6.',
    },
    {
      id: 'uno-call',
      trigger: 'event:uno',
      title: 'UNO',
      body: 'Tap the small UNO button before or while you play your second-to-last card. The button is small on purpose, so the call is easy to miss.',
    },
    {
      id: 'caught-open',
      trigger: 'event:uno-missed',
      title: 'Caught!',
      body: 'This player is down to one card without calling UNO. Press the small Caught button before the next player acts, and they draw 2. The button is small on purpose too.',
    },
    {
      id: 'caught-done',
      trigger: 'event:caught',
      title: 'Caught',
      body: 'The player who forgot UNO drew 2 cards. The turn carries on.',
    },
    {
      id: 'drew-unplayable',
      trigger: 'event:drew-unplayable',
      title: 'Nothing to play',
      body: 'The drawn card does not match, so your turn passes to the next player.',
    },
    {
      id: 'went-out',
      trigger: 'event:went-out',
      title: 'Going out',
      body: 'Playing your last card ends the round. Everyone else scores the points left in their hand. Demo rounds are never recorded, so deal the first real round when you are ready.',
    },
  ];
}

export function classicDemoScenario(playerIds: string[]): LiveDemoScenario | null {
  if (playerIds.length < MIN_DEMO_PLAYERS || playerIds.length > MAX_DEMO_PLAYERS) return null;
  return {
    decks: DEMO_DECK_COUNT,
    deckOrder: classicDemoDeckOrder(playerIds.length),
    coachSteps: coachStepsFor(playerIds[0], playerIds[1]),
  };
}
