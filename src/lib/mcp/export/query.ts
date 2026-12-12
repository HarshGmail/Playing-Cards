import { ObjectId } from 'mongodb';
import { McpToolError } from '@/lib/mcp/errors';
import { normaliseUsername } from '@/lib/mcp/toolKit';
import { aggregateName } from './aggregate';
import {
  acceptedFiltersOf,
  AggregateSpec,
  ColumnDefinition,
  DATASET_FILTERS,
  DATASET_OUTCOMES,
  DatasetKey,
  exportableColumnsOf,
  FilterName,
  headersOf,
  isNumericColumn,
  REGRET_COLUMN_BY_DATASET,
  SortOrder,
} from './dictionary';
import { definedEntries } from './queryInput';
import { resolveUsername } from './scope';
import type { SortPlan } from './sortPage';

export const MATCH_NOT_FOUND_MESSAGE = 'Match not found, or you cannot view it.';
export const MAX_SCAN_ROWS = 20000;

const DEFAULT_SORT_ORDER: SortOrder = 'asc';
const DEAL_NUMBER_COLUMN = 'deal_number';
const ROUND_COLUMN = 'round';

export interface AggregationPlan {
  groupBy: string[];
  aggregates: AggregateSpec[];
}

export interface ExportQuery {
  player: string | null;
  opponent: string | null;
  matchIds: string[];
  until: Date | null;
  dealFrom: number | null;
  dealTo: number | null;
  roundFrom: number | null;
  roundTo: number | null;
  outcome: string | null;
  minRegret: number | null;
  maxRegret: number | null;
  fields: string[] | null;
  orderBy: string | null;
  order: SortOrder | null;
  groupBy: string[];
  aggregate: AggregateSpec[];
}

export interface ExportRequest {
  viewerId: string;
  dataset: DatasetKey;
  game: string | string[];
  matchId: string | null;
  since: Date | null;
  limit: number;
  cursor: string | null;
  query?: Partial<ExportQuery>;
}

export interface RangeFilter {
  column: string;
  from: number | null;
  to: number | null;
}

export interface ExportPlan {
  headers: string[];
  sort: SortPlan | null;
  aggregation: AggregationPlan | null;
  playerId: string | null;
  subjectId: string;
  outcome: string | null;
  ranges: RangeFilter[];
  participantIds: string[];
  matchIds: string[];
  until: Date | null;
  unmatched: boolean;
  referencedColumns: ReadonlySet<string>;
}

const EMPTY_QUERY: ExportQuery = {
  player: null,
  opponent: null,
  matchIds: [],
  until: null,
  dealFrom: null,
  dealTo: null,
  roundFrom: null,
  roundTo: null,
  outcome: null,
  minRegret: null,
  maxRegret: null,
  fields: null,
  orderBy: null,
  order: null,
  groupBy: [],
  aggregate: [],
};

export function scanLimitMessage(): string {
  return `This query would read more than ${MAX_SCAN_ROWS} rows. Narrow it with matchIds, since, until, game or player, then try again.`;
}

export function gamesOf(game: string | string[]): string[] {
  return Array.isArray(game) ? game : [game];
}

type FilterPresence = [FilterName, (query: ExportQuery) => boolean];

const PRESENT_FILTERS: FilterPresence[] = [
  ['player', (query) => query.player !== null],
  ['opponent', (query) => query.opponent !== null],
  ['matchIds', (query) => query.matchIds.length > 0],
  ['until', (query) => query.until !== null],
  ['dealFrom', (query) => query.dealFrom !== null],
  ['dealTo', (query) => query.dealTo !== null],
  ['roundFrom', (query) => query.roundFrom !== null],
  ['roundTo', (query) => query.roundTo !== null],
  ['outcome', (query) => query.outcome !== null],
  ['minRegret', (query) => query.minRegret !== null],
  ['maxRegret', (query) => query.maxRegret !== null],
];

function requireAcceptedFilters(dataset: DatasetKey, query: ExportQuery): void {
  const accepted = DATASET_FILTERS[dataset];
  for (const [name, isPresent] of PRESENT_FILTERS) {
    if (isPresent(query) && !accepted.includes(name)) {
      throw new McpToolError(
        `${name} does not apply to ${dataset}. Filters for ${dataset}: ${acceptedFiltersOf(dataset).join(', ')}.`
      );
    }
  }
}

function columnsByName(dataset: DatasetKey): Map<string, ColumnDefinition> {
  return new Map(
    exportableColumnsOf(dataset).map((definition): [string, ColumnDefinition] => [
      definition.name,
      definition,
    ])
  );
}

function requireColumn(
  columns: Map<string, ColumnDefinition>,
  dataset: DatasetKey,
  name: string
): ColumnDefinition {
  const definition = columns.get(name);
  if (!definition) {
    throw new McpToolError(
      `Unknown column ${name} for ${dataset}. Valid columns: ${[...columns.keys()].join(', ')}.`
    );
  }
  return definition;
}

function repeatedName(names: string[]): string | undefined {
  return names.find((name, index) => names.indexOf(name) !== index);
}

function checkedFields(dataset: DatasetKey, fields: string[]): string[] {
  const columns = columnsByName(dataset);
  fields.forEach((name) => requireColumn(columns, dataset, name));
  const repeated = repeatedName(fields);
  if (repeated !== undefined) throw new McpToolError(`fields lists ${repeated} more than once.`);
  return fields;
}

function sortFor(dataset: DatasetKey, query: ExportQuery): SortPlan | null {
  if (query.orderBy === null) {
    if (query.order !== null) throw new McpToolError('order needs orderBy.');
    return null;
  }
  const definition = requireColumn(columnsByName(dataset), dataset, query.orderBy);
  return { column: definition.name, order: query.order ?? DEFAULT_SORT_ORDER };
}

function aggregationFor(dataset: DatasetKey, query: ExportQuery): AggregationPlan | null {
  if (query.groupBy.length > 0 && query.aggregate.length === 0) {
    throw new McpToolError(
      'groupBy needs at least one aggregate, for example {"column":"score","fn":"avg"}.'
    );
  }
  if (query.aggregate.length === 0) return null;
  if (query.fields !== null) {
    throw new McpToolError(
      'fields does not apply to an aggregate query. Its output is the groupBy columns followed by the aggregates.'
    );
  }
  if (query.orderBy !== null || query.order !== null) {
    throw new McpToolError('orderBy and order do not apply to an aggregate query.');
  }
  const columns = columnsByName(dataset);
  query.groupBy.forEach((name) => requireColumn(columns, dataset, name));
  for (const spec of query.aggregate) {
    const definition = requireColumn(columns, dataset, spec.column);
    if (spec.fn !== 'count' && !isNumericColumn(definition)) {
      throw new McpToolError(
        `${spec.fn} needs a numeric column, and ${spec.column} is ${definition.type}. Use count to count any column.`
      );
    }
  }
  const names = query.aggregate.map(aggregateName);
  const repeated = repeatedName(names);
  if (repeated !== undefined) throw new McpToolError(`aggregate lists ${repeated} more than once.`);
  return { groupBy: query.groupBy, aggregates: query.aggregate };
}

function outcomeFor(dataset: DatasetKey, outcome: string | null): string | null {
  if (outcome === null) return null;
  const allowed = DATASET_OUTCOMES[dataset] ?? [];
  if (!allowed.includes(outcome)) {
    throw new McpToolError(`outcome must be one of ${allowed.join(', ')} for ${dataset}.`);
  }
  return outcome;
}

function rangeOf(
  column: string,
  from: number | null,
  to: number | null,
  names: [string, string]
): RangeFilter | null {
  if (from === null && to === null) return null;
  if (from !== null && to !== null && from > to) {
    throw new McpToolError(`${names[0]} must not be above ${names[1]}.`);
  }
  return { column, from, to };
}

function regretColumnOf(dataset: DatasetKey): string {
  const column = REGRET_COLUMN_BY_DATASET[dataset];
  if (column === undefined) throw new McpToolError(`minRegret and maxRegret do not apply to ${dataset}.`);
  return column;
}

function rangesFor(dataset: DatasetKey, query: ExportQuery): RangeFilter[] {
  const regretRange =
    query.minRegret === null && query.maxRegret === null
      ? null
      : rangeOf(regretColumnOf(dataset), query.minRegret, query.maxRegret, ['minRegret', 'maxRegret']);
  const ranges = [
    rangeOf(DEAL_NUMBER_COLUMN, query.dealFrom, query.dealTo, ['dealFrom', 'dealTo']),
    rangeOf(ROUND_COLUMN, query.roundFrom, query.roundTo, ['roundFrom', 'roundTo']),
    regretRange,
  ];
  return ranges.filter((range): range is RangeFilter => range !== null);
}

function checkedMatchIds(matchIds: string[]): string[] {
  if (matchIds.some((id) => !ObjectId.isValid(id))) throw new McpToolError(MATCH_NOT_FOUND_MESSAGE);
  return [...new Set(matchIds)];
}

function participantIdsFor(
  subjectId: string,
  playerId: string | null,
  opponentId: string | null
): string[] {
  if (opponentId !== null) return [subjectId, opponentId];
  return playerId === null ? [] : [playerId];
}

function referencedColumnsOf(
  headers: string[],
  sort: SortPlan | null,
  aggregation: AggregationPlan | null,
  ranges: RangeFilter[]
): ReadonlySet<string> {
  const aggregationColumns = aggregation
    ? [...aggregation.groupBy, ...aggregation.aggregates.map((spec) => spec.column)]
    : [];
  return new Set([
    ...headers,
    ...(sort ? [sort.column] : []),
    ...aggregationColumns,
    ...ranges.map((range) => range.column),
  ]);
}

export async function planExport(request: ExportRequest): Promise<ExportPlan> {
  const query: ExportQuery = { ...EMPTY_QUERY, ...definedEntries(request.query ?? {}) };
  requireAcceptedFilters(request.dataset, query);
  const sort = sortFor(request.dataset, query);
  const aggregation = aggregationFor(request.dataset, query);
  const headers =
    query.fields === null ? headersOf(request.dataset) : checkedFields(request.dataset, query.fields);
  const ranges = rangesFor(request.dataset, query);
  const outcome = outcomeFor(request.dataset, query.outcome);
  const matchIds = checkedMatchIds(query.matchIds);

  const playerId =
    query.player === null ? null : await resolveUsername(normaliseUsername(query.player));
  const opponentId =
    query.opponent === null ? null : await resolveUsername(normaliseUsername(query.opponent));
  const unmatched =
    (query.player !== null && playerId === null) || (query.opponent !== null && opponentId === null);
  const subjectId = playerId ?? request.viewerId;

  return {
    headers,
    sort,
    aggregation,
    playerId,
    subjectId,
    outcome,
    ranges,
    participantIds: participantIdsFor(subjectId, playerId, opponentId),
    matchIds,
    until: query.until,
    unmatched,
    referencedColumns: referencedColumnsOf(headers, sort, aggregation, ranges),
  };
}
