/**
 * The games this app knows about.
 *
 * Deliberately free of any `.md` import so it stays safe for client components —
 * the rules text itself is pulled in only by the server-rendered pages under
 * src/app/rules/. This catalog is just labels and metadata.
 *
 * `gameType` is stored on the match document. Today it mostly drives which
 * rules link to show, but it is also the hook that later lets rule-aware
 * features (declaration validation, auto-scoring) apply per match instead of
 * being guessed at.
 */

export type GameType = 'least-count' | 'other';

export interface GameDefinition {
  type: GameType;
  label: string;
  /** One-liner shown beside the picker and on the rules index. */
  blurb: string;
  /** In-app rules page, or null when we have no written rules for it. */
  rulesPath: string | null;
  /** Prefilled ranking direction when this game is picked. */
  defaultRankPreference: 'highest-first' | 'lowest-first';
}

export const GAMES: Record<GameType, GameDefinition> = {
  'least-count': {
    type: 'least-count',
    label: 'Least Count',
    blurb:
      '13-card, two decks, hidden joker. Lowest cumulative score wins the match.',
    rulesPath: '/rules/least-count',
    defaultRankPreference: 'lowest-first',
  },
  other: {
    type: 'other',
    label: 'Other',
    blurb: 'Any other card game — name it yourself and keep score.',
    rulesPath: null,
    defaultRankPreference: 'highest-first',
  },
};

/** Display order for pickers. */
export const GAME_TYPES: GameType[] = ['least-count', 'other'];

/**
 * Matches created before `gameType` existed were all Least Count, so a missing
 * field reads as that rather than as unknown.
 */
export const DEFAULT_GAME_TYPE: GameType = 'least-count';

export function isGameType(value: unknown): value is GameType {
  return value === 'least-count' || value === 'other';
}

/** Normalises a possibly-absent stored value into a known game type. */
export function toGameType(value: unknown): GameType {
  return isGameType(value) ? value : DEFAULT_GAME_TYPE;
}

/**
 * What to call the game in the UI. 'other' carries a free-text label so a match
 * can still say what was played; everything else uses the catalog label.
 */
export function gameDisplayName(
  gameType: GameType | undefined,
  gameLabel?: string | null
): string {
  const type = toGameType(gameType);
  if (type === 'other') {
    return gameLabel?.trim() || GAMES.other.label;
  }
  return GAMES[type].label;
}

/** Rules page for a match's game, or null when there are none to link to. */
export function rulesPathFor(gameType: GameType | undefined, gameLabel?: string | null): string | null {
  return GAMES[toGameType(gameType)].rulesPath ?? namedVariantFor(gameType, gameLabel)?.rulesPath ?? null;
}

export type GameFamily = 'least-count' | 'uno';

export const GAME_FAMILY_LABELS: Record<GameFamily, string> = {
  'least-count': 'Least Count',
  uno: 'UNO',
};

export interface NamedVariant {
  key: string;
  label: string;
  blurb: string;
  rulesPath: string;
  family: GameFamily;
  defaultRankPreference: 'highest-first' | 'lowest-first';
}

export const LEAST_SHOWDOWN: NamedVariant = {
  key: 'least-showdown',
  label: 'Least Showdown',
  blurb: '7 cards and an open joker. Call Show when you are lowest; a wrong show adds 50 to your total.',
  rulesPath: '/rules/least-showdown',
  family: 'least-count',
  defaultRankPreference: 'lowest-first',
};

export const UNO_CLASSIC: NamedVariant = {
  key: 'uno',
  label: 'UNO',
  blurb: 'Classic 108-card UNO. Match colour, number or symbol and be first to empty your hand.',
  rulesPath: '/rules/uno',
  family: 'uno',
  defaultRankPreference: 'highest-first',
};

export const LIARS_UNO: NamedVariant = {
  key: 'liar-s-uno',
  label: "Liar's UNO",
  blurb: "Play Liar's Cards face down and claim what they are. Get caught bluffing and you draw.",
  rulesPath: '/rules/liars-uno',
  family: 'uno',
  defaultRankPreference: 'highest-first',
};

export const UNO_NO_MERCY: NamedVariant = {
  key: 'uno-no-mercy',
  label: 'UNO No Mercy',
  blurb: '168 brutal cards, stacked draws, 7-0 swaps and the Mercy rule: hold 25 cards and you are out.',
  rulesPath: '/rules/uno-no-mercy',
  family: 'uno',
  defaultRankPreference: 'highest-first',
};

export const UNO_FLIP: NamedVariant = {
  key: 'uno-flip',
  label: 'UNO Flip',
  blurb: 'Double-sided deck. A Flip card turns every card over to the much nastier Dark Side.',
  rulesPath: '/rules/uno-flip',
  family: 'uno',
  defaultRankPreference: 'highest-first',
};

export const NAMED_VARIANTS: NamedVariant[] = [LEAST_SHOWDOWN, UNO_CLASSIC, LIARS_UNO, UNO_NO_MERCY, UNO_FLIP];

export function namedVariantsIn(family: GameFamily): NamedVariant[] {
  return NAMED_VARIANTS.filter((variant) => variant.family === family);
}

export function namedVariantByKey(key: string): NamedVariant | null {
  return NAMED_VARIANTS.find((variant) => variant.key === key) ?? null;
}

export function namedVariantFor(
  gameType: GameType | undefined,
  gameLabel?: string | null
): NamedVariant | null {
  return namedVariantByKey(ratingGameFor(gameType, gameLabel).key);
}

export function canonicalGameLabel(gameLabel: string): string {
  return namedVariantFor('other', gameLabel)?.label ?? gameLabel;
}

export function isLeastShowdown(gameType: GameType | undefined, gameLabel?: string | null): boolean {
  return namedVariantFor(gameType, gameLabel)?.key === LEAST_SHOWDOWN.key;
}

export interface RatingGame {
  key: string;
  name: string;
}

export const PRIMARY_RATING_GAME: RatingGame = {
  key: DEFAULT_GAME_TYPE,
  name: GAMES[DEFAULT_GAME_TYPE].label,
};

export const RATING_GAME_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ALL_GAMES_KEY = '_all';

const NON_SLUG_CHARACTERS = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;

function slugify(label: string): string {
  return label.toLowerCase().replace(NON_SLUG_CHARACTERS, '-').replace(EDGE_DASHES, '');
}

export function ratingGameFor(
  gameType: GameType | undefined,
  gameLabel?: string | null
): RatingGame {
  const type = toGameType(gameType);
  const name = gameDisplayName(type, gameLabel);
  if (type !== 'other') return { key: type, name };
  return { key: slugify(name) || type, name };
}
