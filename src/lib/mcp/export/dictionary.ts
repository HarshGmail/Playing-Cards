export const DATASET_KEYS = [
  'matches',
  'rounds',
  'standings',
  'online_deals',
  'online_moves',
  'move_quality',
  'player_stats',
  'records',
  'milestones',
] as const;

export type DatasetKey = (typeof DATASET_KEYS)[number];

export const MATCH_SCOPED_DATASETS: ReadonlySet<DatasetKey> = new Set<DatasetKey>([
  'matches',
  'rounds',
  'standings',
  'online_deals',
  'online_moves',
  'move_quality',
]);

export const MATCH_FILTERABLE_DATASETS: ReadonlySet<DatasetKey> = new Set<DatasetKey>([
  ...MATCH_SCOPED_DATASETS,
  'records',
]);

export type ColumnType = 'text' | 'integer' | 'decimal' | 'boolean' | 'timestamp' | 'card';

export interface ColumnDefinition {
  name: string;
  type: ColumnType;
  meaning: string;
}

function column(name: string, type: ColumnType, meaning: string): ColumnDefinition {
  return { name, type, meaning };
}

export const DATASET_COLUMNS: Record<DatasetKey, ColumnDefinition[]> = {
  matches: [
    column('match_id', 'text', 'Match id'),
    column('name', 'text', 'Match name'),
    column('game', 'text', 'Game key, e.g. least-count, uno'),
    column('status', 'text', 'active or ended'),
    column('created_at', 'timestamp', 'Created time, UTC ISO 8601'),
    column('ended_at', 'timestamp', 'Ended time; blank while active'),
    column('rounds_played', 'integer', 'Rounds scored so far'),
    column('rank_preference', 'text', 'lowest-first (lowest total wins) or highest-first'),
    column('your_position', 'integer', 'Your current position; blank if you have no standing'),
    column('your_total', 'integer', 'Your current total'),
    column('your_role', 'text', 'creator, player, spectator or viewer (friend of a player)'),
  ],
  rounds: [
    column('match_id', 'text', 'Match id'),
    column('round', 'integer', 'Round number, starting at 1'),
    column('player_username', 'text', 'Player username'),
    column('score', 'integer', 'Points scored in that round'),
    column('wrong_show', 'boolean', 'True if the score carries a wrong-show penalty'),
    column('entered_at', 'timestamp', 'When the score was entered'),
  ],
  standings: [
    column('match_id', 'text', 'Match id'),
    column('position', 'integer', 'Position in the match, 1 is first'),
    column('player_username', 'text', 'Player username'),
    column('total', 'integer', 'Running total across rounds'),
    column('games_won', 'integer', 'Rounds won (best score in a round)'),
    column('rounds_played', 'integer', 'Rounds this player took part in'),
    column('is_dnf', 'boolean', 'True if the player dropped out'),
  ],
  online_deals: [
    column('match_id', 'text', 'Match id'),
    column('deal_number', 'integer', 'Deal number within the match'),
    column('round', 'integer', 'Match round this deal scored into'),
    column('outcome', 'text', 'show or cancelled'),
    column('decks', 'integer', 'Decks in the shoe'),
    column('joker_rank', 'text', 'Rank acting as the joker'),
    column('first_open_card', 'card', 'First open card, compact code'),
    column('first_player_username', 'text', 'Player who started the deal'),
    column('show_by_username', 'text', 'Player who called Show; blank if cancelled'),
    column('show_correct', 'boolean', 'True if the Show was a safe show'),
    column(
      'show_margin',
      'integer',
      'Lowest other total minus the shower total; negative is a wrong show'
    ),
    column('show_lap', 'integer', 'Lap on which Show was called'),
    column('laps', 'integer', 'Laps completed when the deal ended'),
    column('moves_count', 'integer', 'Put-down moves in the deal'),
  ],
  online_moves: [
    column('match_id', 'text', 'Match id'),
    column('deal_number', 'integer', 'Deal number within the match'),
    column('move_index', 'integer', 'Position in the deal move log, starting at 0'),
    column('seat_username', 'text', 'Player who acted'),
    column('put_down', 'card', 'Compact cards put down; blank for a Show'),
    column('pick', 'text', 'open, closed, none or show'),
    column('got', 'card', 'Compact card picked up; blank when no pick'),
    column('penalty_target_username', 'text', 'Player who drew a pick-two penalty'),
    column('penalty_cards', 'card', 'Compact cards drawn as the penalty'),
  ],
  move_quality: [
    column('match_id', 'text', 'Match id'),
    column('player_username', 'text', 'Player username'),
    column('rounds_won', 'integer', 'Rounds where this player had the lowest score'),
    column('wrong_shows', 'integer', 'Wrong Shows called'),
    column('best_move_pct', 'decimal', 'Percent of turns that were best moves, 0 to 100'),
    column('avg_regret', 'decimal', 'Average points lost per turn against the best move'),
    column('missed_wins', 'integer', 'Winning Shows not called'),
    column(
      'luck',
      'decimal',
      'Average over closed draws: expected total minus actual total; positive is lucky, negative is unlucky'
    ),
    column('ideal_wins', 'integer', 'Deals won by an ideal Show'),
  ],
  player_stats: [
    column('game', 'text', 'Game key; all for the overall row'),
    column('rating', 'integer', 'Rating'),
    column('peak_rating', 'integer', 'Highest rating reached'),
    column('rated_matches', 'integer', 'Matches counted toward rating'),
    column('matches', 'integer', 'Matches played'),
    column('wins', 'integer', 'Match wins'),
    column('win_pct', 'decimal', 'Rounds won divided by rounds played, 0 to 1'),
    column('rounds', 'integer', 'Rounds played'),
    column('game_wins', 'integer', 'Rounds won'),
    column('current_game_streak', 'integer', 'Current round-win streak; all row only'),
    column('current_match_streak', 'integer', 'Current match-win streak; all row only'),
    column('current_day_streak', 'integer', 'Consecutive days played; all row only'),
    column('milestones_unlocked', 'integer', 'Milestones unlocked; all row only'),
    column('rating_uncertainty', 'integer', 'Rating uncertainty, the ± shown beside the rating'),
    column('rated_rounds', 'integer', 'Rounds counted toward rating'),
  ],
  records: [
    column('game', 'text', 'Game key the record belongs to'),
    column('kind', 'text', 'matchWins or gameWins'),
    column('threshold', 'integer', 'Wins needed for the record'),
    column('holder_username', 'text', 'Record holder username'),
    column(
      'count',
      'integer',
      'Matches (matchWins) or rounds (gameWins) played when reached; lower is faster'
    ),
    column('achieved_at', 'timestamp', 'When the record was reached'),
    column('match_id', 'text', 'Match where the record was reached'),
  ],
  milestones: [
    column('milestone_id', 'text', 'Milestone id'),
    column('title', 'text', 'Milestone title'),
    column('track', 'text', 'Milestone track label'),
    column('tier', 'text', 'Bronze, Silver, Gold or Legend'),
    column('achieved_at', 'timestamp', 'When it was unlocked'),
  ],
};

export const ONLINE_MOVE_REGRET_COLUMN = 'regret';

const OPTIONAL_COLUMNS: Partial<Record<DatasetKey, ColumnDefinition[]>> = {
  rounds: [column('game', 'text', 'Game key of the match the score belongs to')],
  online_moves: [
    column(ONLINE_MOVE_REGRET_COLUMN, 'decimal', 'Points lost against the best move; blank for a Show'),
  ],
};

export function headersOf(dataset: DatasetKey): string[] {
  return DATASET_COLUMNS[dataset].map((definition) => definition.name);
}

export function exportableColumnsOf(dataset: DatasetKey): ColumnDefinition[] {
  return [...DATASET_COLUMNS[dataset], ...(OPTIONAL_COLUMNS[dataset] ?? [])];
}

export function optionalColumnsOf(dataset: DatasetKey): ColumnDefinition[] {
  return OPTIONAL_COLUMNS[dataset] ?? [];
}

export function isNumericColumn(definition: ColumnDefinition): boolean {
  return definition.type === 'integer' || definition.type === 'decimal';
}

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export const AGGREGATE_FUNCTIONS = ['count', 'sum', 'avg', 'min', 'max'] as const;
export type AggregateFunction = (typeof AGGREGATE_FUNCTIONS)[number];

export interface AggregateSpec {
  column: string;
  fn: AggregateFunction;
}

export type FilterName =
  | 'player'
  | 'opponent'
  | 'matchIds'
  | 'until'
  | 'dealFrom'
  | 'dealTo'
  | 'roundFrom'
  | 'roundTo'
  | 'outcome'
  | 'minRegret'
  | 'maxRegret';

const MATCH_LEVEL_FILTERS: FilterName[] = ['matchIds', 'until', 'player', 'opponent'];

export const DATASET_FILTERS: Record<DatasetKey, FilterName[]> = {
  matches: [...MATCH_LEVEL_FILTERS, 'outcome'],
  rounds: [...MATCH_LEVEL_FILTERS, 'roundFrom', 'roundTo'],
  standings: [...MATCH_LEVEL_FILTERS],
  online_deals: [...MATCH_LEVEL_FILTERS, 'dealFrom', 'dealTo', 'roundFrom', 'roundTo', 'outcome'],
  online_moves: [
    ...MATCH_LEVEL_FILTERS,
    'dealFrom',
    'dealTo',
    'outcome',
    'minRegret',
    'maxRegret',
  ],
  move_quality: [...MATCH_LEVEL_FILTERS, 'minRegret', 'maxRegret'],
  player_stats: [],
  records: ['matchIds', 'until', 'player'],
  milestones: [],
};

export const DATASET_OUTCOMES: Partial<Record<DatasetKey, string[]>> = {
  matches: ['won', 'lost', 'dnf'],
  online_deals: ['show_correct', 'show_wrong', 'no_show'],
  online_moves: ['show', 'pick_open', 'pick_closed', 'no_pick'],
};

export const REGRET_COLUMN_BY_DATASET: Partial<Record<DatasetKey, string>> = {
  move_quality: 'avg_regret',
  online_moves: ONLINE_MOVE_REGRET_COLUMN,
};

export function acceptedFiltersOf(dataset: DatasetKey): string[] {
  return [
    ...(dataset === 'milestones' ? [] : ['game']),
    ...(MATCH_FILTERABLE_DATASETS.has(dataset) ? ['matchId', 'since'] : []),
    ...DATASET_FILTERS[dataset],
  ];
}
