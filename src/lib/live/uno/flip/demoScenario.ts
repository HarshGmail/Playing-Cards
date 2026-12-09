import type { LiveCoachStep, LiveDemoScenario } from '../../engine';
import { storedCardCode } from '../core/faces';
import { buildFlipDeck, FLIP_HAND_SIZE } from './deck';

const MIN_DEMO_PLAYERS = 2;
const MAX_DEMO_PLAYERS = 6;
const DEMO_DECK_COUNT = 1;
const SCRIPTED_SEATS = 2;

function card(light: string, dark: string): string {
  return storedCardCode(light, dark);
}

const ALICE_HAND = [
  card('RI', 'PV'),
  card('RR', 'PR'),
  card('RF', 'PF'),
  card('RI', 'PV'),
  card('RS', 'PE'),
  card('YF', 'TF'),
  card('R4', 'P4'),
];
const BOB_SCRIPTED_HAND = [card('RR', 'PR'), card('W2', 'WC')];
const OPENING_CARD = card('R5', 'P5');
const FIRST_DRAW = card('B8', 'U8');
const POST_FLIP_DRAWS = [
  card('G9', 'O9'),
  card('G1', 'O1'),
  card('G2', 'O2'),
  card('B3', 'U3'),
  card('B4', 'U4'),
  card('Y5', 'T5'),
  card('Y2', 'T2'),
];

function takeCodes(deck: string[], codes: string[]): string[] {
  return codes.reduce((remaining, code) => {
    const index = remaining.indexOf(code);
    if (index < 0) throw new Error(`The flip demo deck has no ${code} to script`);
    return [...remaining.slice(0, index), ...remaining.slice(index + 1)];
  }, deck);
}

function interleave(hands: string[][]): string[] {
  return Array.from({ length: FLIP_HAND_SIZE }, (_, position) =>
    hands.map((hand) => hand[position])
  ).flat();
}

export function flipDemoDeckOrder(playerCount: number): string[] {
  const scripted = [...ALICE_HAND, ...BOB_SCRIPTED_HAND, OPENING_CARD, FIRST_DRAW, ...POST_FLIP_DRAWS];
  const filler = takeCodes(buildFlipDeck(), scripted);
  const bobFiller = filler.slice(0, FLIP_HAND_SIZE - BOB_SCRIPTED_HAND.length);
  let cursor = bobFiller.length;
  const extraHands = Array.from({ length: playerCount - SCRIPTED_SEATS }, () => {
    const hand = filler.slice(cursor, cursor + FLIP_HAND_SIZE);
    cursor += FLIP_HAND_SIZE;
    return hand;
  });
  const hands = [ALICE_HAND, [...BOB_SCRIPTED_HAND, ...bobFiller], ...extraHands];
  const middle = filler.slice(cursor);
  return [
    ...interleave(hands),
    OPENING_CARD,
    FIRST_DRAW,
    ...middle,
    ...[...POST_FLIP_DRAWS].reverse(),
  ];
}

function coachStepsFor(aliceId: string): LiveCoachStep[] {
  return [
    {
      id: 'two-sides',
      trigger: 'start',
      title: 'Two sides',
      body: 'Every card has a Light Side and a Dark Side. You see the Light Sides of your own cards. Each opponent shows you the Dark Sides of theirs, and their Light Sides stay hidden from you.',
    },
    {
      id: 'your-turn',
      trigger: 'turn-of:0',
      forPlayer: aliceId,
      title: 'Your turn',
      body: 'The open card is the red 5 on the Light Side. Play the red Draw One: it matches by colour, and makes the next player draw 1 and miss a turn.',
    },
    {
      id: 'draw-one',
      trigger: 'event:draw-one',
      title: 'Draw One',
      body: 'The next player draws 1 card and misses the turn. A Draw One cannot be stacked, so they cannot pass it on.',
    },
    {
      id: 'reverse',
      trigger: 'event:reverse',
      title: 'Reverse',
      body: 'Reverse changes the direction of play. With two players it works like a Skip, so you play again.',
    },
    {
      id: 'flip',
      trigger: 'event:flip',
      title: 'Flip to the Dark Side',
      body: 'The Flip turns the discard pile over, so the Flip goes to the bottom and the card that was at the bottom comes up. The draw pile and every hand turn over too. Play now continues on the Dark Side.',
    },
    {
      id: 'nothing-to-play',
      trigger: 'event:drew-unplayable',
      title: "Can't match? Draw",
      body: 'The drawn card is not pink or a 5, so it cannot be played and the turn passes on.',
    },
    {
      id: 'draw-five',
      trigger: 'event:draw-five',
      title: 'Draw Five',
      body: 'On the Dark Side, Draw Five makes the next player draw 5 and miss the turn. Like Draw One, it cannot be stacked.',
    },
    {
      id: 'skip-everyone',
      trigger: 'event:skip-everyone',
      title: 'Skip Everyone',
      body: 'Skip Everyone skips every other player, so the turn comes straight back to the player who played it.',
    },
    {
      id: 'uno',
      trigger: 'event:uno',
      title: 'UNO',
      body: 'You called UNO as you played your second-to-last card. Tap the small UNO button before you play it. If you forget, the next player can press Caught before their turn and you draw 2.',
    },
    {
      id: 'wild-draw-color',
      trigger: 'event:wild-draw-color',
      forPlayer: aliceId,
      title: 'Wild Draw Color',
      body: 'Bob chose teal. You keep drawing until you draw a teal card, then you miss the turn. Bob may only play this with no pink card in hand, so you can challenge it.',
    },
    {
      id: 'challenge',
      trigger: 'event:challenge-guilty',
      title: 'Challenge',
      body: 'The app checks the challenged hand for the colour in play and keeps the hand hidden. Guilty means the player who played the card draws the penalty. Innocent means you draw it plus 2 more.',
    },
    {
      id: 'went-out',
      trigger: 'event:went-out',
      title: 'Going out',
      body: 'Your Flip was your last card. It still turns the table to the Light Side, then every other hand is scored on the side the round ends on. The winner scores 0.',
    },
  ];
}

export function flipDemoScenario(playerIds: string[]): LiveDemoScenario | null {
  if (playerIds.length < MIN_DEMO_PLAYERS || playerIds.length > MAX_DEMO_PLAYERS) return null;
  return {
    decks: DEMO_DECK_COUNT,
    deckOrder: flipDemoDeckOrder(playerIds.length),
    coachSteps: coachStepsFor(playerIds[0]),
  };
}
