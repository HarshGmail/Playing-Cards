import { namedVariantByKey, ratingGameFor, type GameType } from '@/lib/games/catalog';
import type { PlayMode } from '@/lib/games/playMode';

export const PUBLIC_STATS_FORMAT_LIMIT = 6;
export const PUBLIC_STATS_REVALIDATE_SECONDS = 300;
export const PUBLIC_STATS_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=900';
const ONLINE_PLAY_MODE: PlayMode = 'online';

export interface PublicStatsTotals {
  players: number;
  matchesPlayed: number;
  roundsPlayed: number;
  liveGamesPlayed: number;
}

export interface PublicFormatRow {
  key: string;
  label: string;
  matches: number;
  rounds: number;
  players: number;
}

export interface PublicStats {
  totals: PublicStatsTotals;
  formats: PublicFormatRow[];
  otherFormatsCount: number;
}

export interface PublicMatchSummary {
  matchId: string;
  gameType: GameType | undefined;
  gameLabel: string | null | undefined;
  playMode: PlayMode | null | undefined;
  playerIds: string[];
}

export interface PublicMatchRounds {
  matchId: string;
  rounds: number;
}

export interface PublicStatsInput {
  playerCount: number;
  matches: PublicMatchSummary[];
  roundsByMatch: PublicMatchRounds[];
}

interface FormatAccumulator {
  key: string;
  label: string;
  matches: number;
  rounds: number;
  playerIds: Set<string>;
}

export function formatLabelFor(key: string, fallbackName: string): string {
  return namedVariantByKey(key)?.label ?? fallbackName;
}

export function compareFormatRows(a: PublicFormatRow, b: PublicFormatRow): number {
  return b.matches - a.matches || b.rounds - a.rounds || a.label.localeCompare(b.label);
}

function scoredRoundsByMatchId(roundsByMatch: PublicMatchRounds[]): Map<string, number> {
  return new Map(
    roundsByMatch.filter((entry) => entry.rounds > 0).map((entry) => [entry.matchId, entry.rounds])
  );
}

function accumulateFormats(
  scoredMatches: Array<{ match: PublicMatchSummary; rounds: number }>
): PublicFormatRow[] {
  const accumulators = new Map<string, FormatAccumulator>();
  for (const { match, rounds } of scoredMatches) {
    const game = ratingGameFor(match.gameType, match.gameLabel);
    const accumulator = accumulators.get(game.key) ?? {
      key: game.key,
      label: formatLabelFor(game.key, game.name),
      matches: 0,
      rounds: 0,
      playerIds: new Set<string>(),
    };
    accumulator.matches += 1;
    accumulator.rounds += rounds;
    match.playerIds.forEach((playerId) => accumulator.playerIds.add(playerId));
    accumulators.set(game.key, accumulator);
  }
  return [...accumulators.values()]
    .filter((accumulator) => accumulator.matches > 0)
    .map((accumulator) => ({
      key: accumulator.key,
      label: accumulator.label,
      matches: accumulator.matches,
      rounds: accumulator.rounds,
      players: accumulator.playerIds.size,
    }));
}

export function buildPublicStats(input: PublicStatsInput): PublicStats {
  const roundsById = scoredRoundsByMatchId(input.roundsByMatch);
  const scoredMatches = input.matches.flatMap((match) => {
    const rounds = roundsById.get(match.matchId);
    return rounds === undefined ? [] : [{ match, rounds }];
  });
  const formats = accumulateFormats(scoredMatches).sort(compareFormatRows);

  return {
    totals: {
      players: input.playerCount,
      matchesPlayed: scoredMatches.length,
      roundsPlayed: scoredMatches.reduce((sum, scored) => sum + scored.rounds, 0),
      liveGamesPlayed: scoredMatches.filter(({ match }) => match.playMode === ONLINE_PLAY_MODE).length,
    },
    formats: formats.slice(0, PUBLIC_STATS_FORMAT_LIMIT),
    otherFormatsCount: Math.max(0, formats.length - PUBLIC_STATS_FORMAT_LIMIT),
  };
}
