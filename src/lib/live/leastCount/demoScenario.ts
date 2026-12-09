import { HAND_SIZE } from '@/lib/cards/card';
import type { LiveCoachStep, LiveDemoScenario } from '../engine';
import {
  CAN_SHOW_TRIGGER,
  DECK_DRAW_TRIGGER,
  OPEN_PICK_TRIGGER,
  TIPLU_SEEN_TRIGGER,
} from './coach';
import { DECK_COPIES, MAX_PLAYERS, MIN_PLAYERS, shoeFor } from './rules';

const cardCode = (face: string) => `${face}.0`;

const DEMO_OPEN_CARD = cardCode('5H');
const DEMO_TIPLU = cardCode('TD');
const SCRIPTED_FIRST_HAND = [
  '6H',
  '7H',
  '8H',
  '2S',
  '3S',
  '4S',
  '9H',
  '9C',
  '9D',
  'JD',
  'QD',
  'TS',
  'AC',
].map(cardCode);
const SCRIPTED_SECOND_HAND = [
  'AC.1',
  '2D.0',
  '4C.0',
  '6D.0',
  '8H.1',
  '9S.0',
  'JH.0',
  'QC.0',
  'KD.0',
  '3H.0',
  '5C.0',
  '7S.0',
  'TD.1',
];

function buildDemoDeck(playerCount: number): string[] {
  const scriptedHands = [SCRIPTED_FIRST_HAND, SCRIPTED_SECOND_HAND];
  const reserved = new Set([DEMO_OPEN_CARD, DEMO_TIPLU, ...scriptedHands.flat()]);
  const remaining = shoeFor().filter((code) => !reserved.has(code));
  const hands = Array.from({ length: playerCount }, (_, seat) =>
    seat < scriptedHands.length ? scriptedHands[seat] : remaining.splice(0, HAND_SIZE)
  );
  const dealtInTurns = Array.from({ length: HAND_SIZE }, (_, position) =>
    hands.map((hand) => hand[position])
  ).flat();
  return [...dealtInTurns, DEMO_OPEN_CARD, DEMO_TIPLU, ...remaining];
}

function coachStepsFor(firstPlayerId: string, secondPlayerId: string): LiveCoachStep[] {
  return [
    {
      id: 'goal',
      trigger: 'start',
      title: 'The goal',
      body: 'Each round adds points to every total, and the lowest total after all rounds wins the match. A round ends when someone calls Show with a valid hand, and that player scores 0.',
    },
    {
      id: 'your-turn',
      trigger: 'turn-of:0',
      forPlayer: firstPlayerId,
      title: 'Your turn',
      body: 'Draw one card, then discard one. Take the open 5♥ from the open pile. Everyone can see it.',
    },
    {
      id: 'open-pick',
      trigger: OPEN_PICK_TRIGGER,
      forPlayer: firstPlayerId,
      title: 'From the open pile',
      body: 'You took the 5♥ from the open pile, so the table knows you wanted hearts. Drawing from the closed deck would have stayed hidden.',
    },
    {
      id: 'lay-sequence',
      trigger: 'after-action:draw',
      forPlayer: firstPlayerId,
      title: 'Forming a pure sequence',
      body: 'Four cards of one suit in a row are a pure sequence. 5♥ 6♥ 7♥ 8♥ is one. Lay it face up now, before you discard. It stays on the table for the round.',
    },
    {
      id: 'discard',
      trigger: 'after-action:lay',
      forPlayer: firstPlayerId,
      title: 'Discarding',
      body: 'Discard one card face up. The four laid cards are locked and score nothing.',
    },
    {
      id: 'tiplu',
      trigger: TIPLU_SEEN_TRIGGER,
      forPlayer: firstPlayerId,
      title: 'The tiplu',
      body: 'You may now look at the tiplu in secret: the 10♦ under the deck. Every 10 is wild for you and can stand in for any card. Keep it to yourself.',
    },
    {
      id: 'blind-draw',
      trigger: 'turn-of:1',
      forPlayer: secondPlayerId,
      title: 'Drawing from the deck',
      body: 'Draw the top card of the closed deck. Nobody else sees it, so it is a blind draw.',
    },
    {
      id: 'blind-card',
      trigger: DECK_DRAW_TRIGGER,
      forPlayer: secondPlayerId,
      title: 'Your blind card',
      body: 'Only you know this card until you discard it. Discard one card to end your turn.',
    },
    {
      id: 'sequence-group',
      trigger: CAN_SHOW_TRIGGER,
      forPlayer: firstPlayerId,
      title: 'Forming a sequence',
      body: 'A sequence is three in a row of one suit. 2♠ 3♠ 4♠ is one of your groups.',
    },
    {
      id: 'set-group',
      trigger: CAN_SHOW_TRIGGER,
      forPlayer: firstPlayerId,
      title: 'Forming a set',
      body: 'A set is three of one rank in three different suits. 9♥ 9♣ 9♦ is one of your groups.',
    },
    {
      id: 'wild-group',
      trigger: CAN_SHOW_TRIGGER,
      forPlayer: firstPlayerId,
      title: 'Wild cards',
      body: 'Every 10 is wild for you. J♦ Q♦ and the 10♠ make a sequence, with the 10♠ standing in for K♦.',
    },
    {
      id: 'show',
      trigger: CAN_SHOW_TRIGGER,
      forPlayer: firstPlayerId,
      title: 'Show',
      body: 'Call Show before you draw. Your nine cards must form three groups with at least one sequence. A valid show ends the round and scores 0.',
    },
    {
      id: 'scoring',
      trigger: 'after-action:show',
      title: 'Scoring',
      body: 'Everyone else scores their loose cards, or their whole hand if they never laid a pure sequence. Demo rounds are never recorded.',
    },
  ];
}

export function leastCountDemoScenario(playerIds: string[]): LiveDemoScenario | null {
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) return null;
  return {
    decks: DECK_COPIES,
    deckOrder: buildDemoDeck(playerIds.length),
    coachSteps: coachStepsFor(playerIds[0], playerIds[1]),
  };
}
