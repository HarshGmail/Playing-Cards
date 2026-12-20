import { buildShoe, HAND_SIZE } from '@/lib/cards/showdownCards';
import type { LiveCoachStep, LiveDemoScenario } from '../engine';

const DEMO_DECK_COUNT = 1;
const MAX_DEMO_PLAYERS = 7;

const cardCode = (face: string) => `${face}.0`;

const DEMO_JOKER = cardCode('TH');
const DEMO_FIRST_OPEN = cardCode('4S');
const SCRIPTED_HANDS = [
  ['JS', '7H', '4D', '8C', '2S', 'QH', '3C'].map(cardCode),
  ['JD', 'QD', 'KD', '7S', '9H', '5C', '6S'].map(cardCode),
];

function buildDemoDeck(playerCount: number): string[] {
  const reserved = new Set([DEMO_JOKER, DEMO_FIRST_OPEN, ...SCRIPTED_HANDS.flat()]);
  const remaining = buildShoe(DEMO_DECK_COUNT).filter((code) => !reserved.has(code));
  const hands = Array.from({ length: playerCount }, (_, seat) =>
    seat < SCRIPTED_HANDS.length ? SCRIPTED_HANDS[seat] : remaining.splice(0, HAND_SIZE)
  );
  const dealtInTurns = Array.from({ length: HAND_SIZE }, (_, position) =>
    hands.map((hand) => hand[position])
  ).flat();
  return [...dealtInTurns, DEMO_JOKER, DEMO_FIRST_OPEN, ...remaining];
}

function coachStepsFor(firstPlayerId: string): LiveCoachStep[] {
  return [
    {
      id: 'joker',
      trigger: 'start',
      title: 'The joker',
      body: 'The card face up beside the deck sets the joker rank for this round. Every card of that rank is worth 0.',
    },
    {
      id: 'your-turn',
      trigger: 'turn-of:0',
      forPlayer: firstPlayerId,
      title: 'Your turn',
      body: 'Put one card down, then take the open card or draw from the deck. Try the J♠: a Jack skips the next player.',
    },
    {
      id: 'pick-up',
      trigger: 'after-action:put-down',
      title: 'Picking up',
      body: 'The open card is the top card of the open pile. A 7♥ can be put down but never picked up.',
    },
    {
      id: 'skip',
      trigger: 'event:skip',
      title: 'Skipped',
      body: 'A Jack skips the next player, so the turn comes straight back round.',
    },
    {
      id: 'matching',
      trigger: 'event:matched',
      title: 'Matching the open card',
      body: 'When your put-down has the same rank as the open card, or a sequence starts at that rank, you can end your turn without picking up.',
    },
    {
      id: 'pick-two',
      trigger: 'event:pick-two',
      title: '7♥ makes the next player draw two',
      body: 'The next player draws two cards from the deck and loses their turn.',
    },
    {
      id: 'show',
      trigger: 'turn-of:0',
      title: 'Show',
      body: 'At the start of your turn, before you put anything down, call Show if your total is strictly the lowest. A wrong Show adds 50 to your total.',
    },
    {
      id: 'demo-over',
      trigger: 'after-action:show',
      title: 'Demo over',
      body: 'Open Round result to see the scores. Demo rounds are never recorded. Deal the first real round when you are ready.',
    },
  ];
}

export function leastShowdownDemoScenario(playerIds: string[]): LiveDemoScenario | null {
  if (playerIds.length < 2 || playerIds.length > MAX_DEMO_PLAYERS) return null;
  return {
    decks: DEMO_DECK_COUNT,
    deckOrder: buildDemoDeck(playerIds.length),
    coachSteps: coachStepsFor(playerIds[0]),
  };
}
