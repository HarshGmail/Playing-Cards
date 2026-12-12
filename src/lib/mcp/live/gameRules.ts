import leastShowdownRules from '../../../../docs/LEAST_SHOWDOWN.md';
import unoRules from '../../../../docs/UNO.md';

export const GAME_RULES_KEYS = ['least-showdown', 'uno'] as const;

export type GameRulesKey = (typeof GAME_RULES_KEYS)[number];

const RULES_TEXT: Record<GameRulesKey, string> = {
  'least-showdown': leastShowdownRules,
  uno: unoRules,
};

export function rulesTextFor(gameKey: GameRulesKey): string {
  return RULES_TEXT[gameKey];
}
