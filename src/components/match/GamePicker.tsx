'use client';

import { useState } from 'react';
import {
  GAME_FAMILY_LABELS,
  GAMES,
  namedVariantByKey,
  namedVariantsIn,
  ratingGameFor,
  type GameType,
  type NamedVariant,
} from '@/lib/games/catalog';
import { usePlayedGamesQuery } from '@/lib/queries/games';
import type { PlayedGame } from '@/types';

type RankPreference = 'highest-first' | 'lowest-first';

export interface GameSelection {
  gameType: GameType;
  gameLabel: string;
}

interface GamePickerProps {
  value: GameSelection;
  onChange: (selection: GameSelection, suggestedRankPreference?: RankPreference) => void;
  onSubmit?: () => void;
  fieldClassName: string;
  labelClassName: string;
}

const LEAST_COUNT_OPTION = 'least-count';
const NEW_GAME_OPTION = 'other:new';
const PLAYED_GAME_PREFIX = 'played:';
const VARIANT_PREFIX = 'variant:';
const GAME_LABEL_MAX_LENGTH = 50;
const LEAST_COUNT_VARIANTS = namedVariantsIn('least-count');
const UNO_VARIANTS = namedVariantsIn('uno');

function playedOptionFor(key: string): string {
  return `${PLAYED_GAME_PREFIX}${key}`;
}

function variantOptionFor(key: string): string {
  return `${VARIANT_PREFIX}${key}`;
}

function variantForOption(option: string): NamedVariant | null {
  return option.startsWith(VARIANT_PREFIX) ? namedVariantByKey(option.slice(VARIANT_PREFIX.length)) : null;
}

function matchingOption(value: GameSelection, playedGames: PlayedGame[]): string {
  if (value.gameType !== 'other') return LEAST_COUNT_OPTION;
  const key = ratingGameFor('other', value.gameLabel).key;
  if (namedVariantByKey(key)) return variantOptionFor(key);
  return playedGames.some((game) => game.key === key) ? playedOptionFor(key) : NEW_GAME_OPTION;
}

function VariantOptions({ variants }: { variants: NamedVariant[] }) {
  return (
    <>
      {variants.map((variant) => (
        <option key={variant.key} value={variantOptionFor(variant.key)}>
          {variant.label}
        </option>
      ))}
    </>
  );
}

export default function GamePicker({
  value,
  onChange,
  onSubmit,
  fieldClassName,
  labelClassName,
}: GamePickerProps) {
  const { data: playedGames = [] } = usePlayedGamesQuery();
  const [typingNewGame, setTypingNewGame] = useState(false);

  const selectedOption = typingNewGame ? NEW_GAME_OPTION : matchingOption(value, playedGames);
  const playedElsewhere = playedGames.filter((game) => !namedVariantByKey(game.key));
  const selectedPlayedGame = playedElsewhere.find(
    (game) => playedOptionFor(game.key) === selectedOption
  );
  const selectedVariant = variantForOption(selectedOption);
  const selectedBlurb =
    selectedVariant?.blurb ??
    (selectedOption === LEAST_COUNT_OPTION ? GAMES['least-count'].blurb : GAMES.other.blurb);

  const handleSelect = (option: string) => {
    if (option === LEAST_COUNT_OPTION) {
      setTypingNewGame(false);
      onChange(
        { gameType: 'least-count', gameLabel: '' },
        GAMES['least-count'].defaultRankPreference
      );
      return;
    }
    if (option === NEW_GAME_OPTION) {
      setTypingNewGame(true);
      onChange({ gameType: 'other', gameLabel: '' }, GAMES.other.defaultRankPreference);
      return;
    }
    const variant = variantForOption(option);
    if (variant) {
      setTypingNewGame(false);
      const history = playedGames.find((game) => game.key === variant.key);
      onChange(
        { gameType: 'other', gameLabel: variant.label },
        history?.rankPreference ?? variant.defaultRankPreference
      );
      return;
    }
    const game = playedGames.find((g) => playedOptionFor(g.key) === option);
    if (!game) return;
    setTypingNewGame(false);
    onChange({ gameType: 'other', gameLabel: game.name }, game.rankPreference);
  };

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="game-picker" className={labelClassName}>
          Game
        </label>
        <select
          id="game-picker"
          value={selectedOption}
          onChange={(e) => handleSelect(e.target.value)}
          className={fieldClassName}
        >
          <optgroup label={GAME_FAMILY_LABELS['least-count']}>
            <option value={LEAST_COUNT_OPTION}>{GAMES['least-count'].label}</option>
            <VariantOptions variants={LEAST_COUNT_VARIANTS} />
          </optgroup>
          <optgroup label={GAME_FAMILY_LABELS.uno}>
            <VariantOptions variants={UNO_VARIANTS} />
          </optgroup>
          {playedElsewhere.length > 0 && (
            <optgroup label="Played before">
              {playedElsewhere.map((game) => (
                <option key={game.key} value={playedOptionFor(game.key)}>
                  {game.name}
                </option>
              ))}
            </optgroup>
          )}
          <option value={NEW_GAME_OPTION}>Other (new game)…</option>
        </select>
        {!selectedPlayedGame && (
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{selectedBlurb}</p>
        )}
      </div>

      {selectedOption === NEW_GAME_OPTION && (
        <div>
          <label htmlFor="game-picker-label" className={labelClassName}>
            Which game?
          </label>
          <input
            id="game-picker-label"
            type="text"
            value={value.gameLabel}
            onChange={(e) => onChange({ gameType: 'other', gameLabel: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && onSubmit?.()}
            placeholder="e.g., Bluff, Rummy, Teen Patti"
            maxLength={GAME_LABEL_MAX_LENGTH}
            className={fieldClassName}
          />
        </div>
      )}
    </div>
  );
}
