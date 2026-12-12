import type { CsvCell } from '@/lib/csv/encode';
import type { AggregateFunction, AggregateSpec } from './dictionary';
import type { CsvRow } from './rows';

type NumericFunction = Exclude<AggregateFunction, 'count'>;

interface Group {
  groupValues: CsvRow;
  members: CsvRow[];
}

const DECIMAL_SCALE = 100;

export function aggregateName(spec: AggregateSpec): string {
  return `${spec.fn}_${spec.column}`;
}

export function aggregateHeaders(groupBy: string[], aggregates: AggregateSpec[]): string[] {
  return [...groupBy, ...aggregates.map(aggregateName)];
}

function isPresent(cell: CsvCell): boolean {
  return cell !== null && cell !== undefined && cell !== '';
}

function roundDecimal(value: number): number {
  return Math.round(value * DECIMAL_SCALE) / DECIMAL_SCALE;
}

function reduceNumbers(numbers: number[], fn: NumericFunction): number {
  const total = numbers.reduce((sum, value) => sum + value, 0);
  switch (fn) {
    case 'sum':
      return total;
    case 'avg':
      return total / numbers.length;
    case 'min':
      return numbers.reduce((lowest, value) => Math.min(lowest, value));
    case 'max':
      return numbers.reduce((highest, value) => Math.max(highest, value));
  }
}

function aggregateCell(members: CsvRow[], spec: AggregateSpec): CsvCell {
  const present = members.map((row) => row[spec.column]).filter(isPresent);
  if (spec.fn === 'count') return present.length;
  const numbers = present.filter((cell): cell is number => typeof cell === 'number');
  if (numbers.length === 0) return spec.fn === 'sum' ? 0 : '';
  return roundDecimal(reduceNumbers(numbers, spec.fn));
}

function groupRows(rows: CsvRow[], groupBy: string[]): Group[] {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const groupValues = Object.fromEntries(groupBy.map((column) => [column, row[column] ?? '']));
    const key = JSON.stringify(Object.values(groupValues));
    const group = groups.get(key);
    if (group) group.members.push(row);
    else groups.set(key, { groupValues, members: [row] });
  }
  return [...groups.values()];
}

export function aggregateRows(
  rows: CsvRow[],
  groupBy: string[],
  aggregates: AggregateSpec[]
): CsvRow[] {
  const groups: Group[] =
    groupBy.length === 0 ? [{ groupValues: {}, members: rows }] : groupRows(rows, groupBy);
  return groups.map(({ groupValues, members }) => ({
    ...groupValues,
    ...Object.fromEntries(
      aggregates.map((spec) => [aggregateName(spec), aggregateCell(members, spec)])
    ),
  }));
}
