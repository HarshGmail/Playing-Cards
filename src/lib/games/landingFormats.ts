import { GAMES, NAMED_VARIANTS, type GameType, type NamedVariant } from './catalog';
import { supportsOnlinePlay } from './playMode';

export interface LandingFormat {
  key: string;
  label: string;
  blurb: string;
  rulesPath: string | null;
  online: boolean;
}

export type OnlineCheck = (gameType: GameType | undefined, gameLabel?: string | null) => boolean;

const LEAST_COUNT_TYPE: GameType = 'least-count';
const NAMED_VARIANT_TYPE: GameType = 'other';

function leastCountFormat(canPlayOnline: OnlineCheck): LandingFormat {
  const game = GAMES[LEAST_COUNT_TYPE];
  return {
    key: game.type,
    label: game.label,
    blurb: game.blurb,
    rulesPath: game.rulesPath,
    online: canPlayOnline(LEAST_COUNT_TYPE),
  };
}

function namedVariantFormat(variant: NamedVariant, canPlayOnline: OnlineCheck): LandingFormat {
  return {
    key: variant.key,
    label: variant.label,
    blurb: variant.blurb,
    rulesPath: variant.rulesPath,
    online: canPlayOnline(NAMED_VARIANT_TYPE, variant.label),
  };
}

export function landingFormats(canPlayOnline: OnlineCheck = supportsOnlinePlay): LandingFormat[] {
  return [
    leastCountFormat(canPlayOnline),
    ...NAMED_VARIANTS.map((variant) => namedVariantFormat(variant, canPlayOnline)),
  ];
}
