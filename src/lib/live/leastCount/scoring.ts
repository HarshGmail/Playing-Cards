import { type Card, handPoints, type Rank } from '@/lib/cards/card';
import { bestGrouping, findDeclaration } from '@/lib/cards/score';
import type { ShowdownCardCode } from '@/lib/cards/showdownCards';
import { cardOf, laidRunOf } from './rules';
import type { LeastCountReveal, LeastCountScoreLine, LeastCountTable } from './table';

const DECLARED_SCORE = 0;

type LineBase = Pick<LeastCountScoreLine, 'playerId' | 'hand' | 'laidRun'>;

function codesOfCards(cards: readonly Card[], hand: readonly ShowdownCardCode[]) {
  const codeByCard = new Map<Card, ShowdownCardCode>(
    cards.map((card, index): [Card, ShowdownCardCode] => [card, hand[index]])
  );
  return (group: readonly Card[]): ShowdownCardCode[] =>
    group.flatMap((card) => {
      const code = codeByCard.get(card);
      return code ? [code] : [];
    });
}

function declaredLine(
  base: LineBase,
  hand: ShowdownCardCode[],
  wildRank: Rank
): LeastCountScoreLine {
  const cards = hand.map(cardOf);
  const codesOf = codesOfCards(cards, hand);
  const declaration = findDeclaration(cards, wildRank) ?? [];
  return {
    ...base,
    score: DECLARED_SCORE,
    scoring: 'declared',
    groups: declaration.map((group) => codesOf(group.cards)),
    loose: [],
  };
}

function laidRunLine(
  base: LineBase,
  hand: ShowdownCardCode[],
  wildRank: Rank
): LeastCountScoreLine {
  const cards = hand.map(cardOf);
  const codesOf = codesOfCards(cards, hand);
  const grouping = bestGrouping(cards, wildRank);
  return {
    ...base,
    score: grouping.score,
    scoring: 'laid-run',
    groups: grouping.groups.map((group) => codesOf(group.cards)),
    loose: codesOf(grouping.leftover),
  };
}

function noRunLine(base: LineBase, hand: ShowdownCardCode[]): LeastCountScoreLine {
  return {
    ...base,
    score: handPoints(hand.map(cardOf)),
    scoring: 'no-run',
    groups: [],
    loose: [...hand],
  };
}

function scoreLine(
  table: LeastCountTable,
  playerId: string,
  showerId: string
): LeastCountScoreLine {
  const hand = table.hands[playerId];
  const laidRun = laidRunOf(table, playerId);
  const base: LineBase = { playerId, hand: [...hand], laidRun };
  if (playerId === showerId) return declaredLine(base, hand, table.tipluRank);
  if (laidRun) return laidRunLine(base, hand, table.tipluRank);
  return noRunLine(base, hand);
}

export function buildReveal(table: LeastCountTable, showerId: string): LeastCountReveal {
  return {
    showerId,
    tipluCard: table.tiplu,
    wildRank: table.tipluRank,
    lines: table.seats.map((playerId) => scoreLine(table, playerId, showerId)),
  };
}
