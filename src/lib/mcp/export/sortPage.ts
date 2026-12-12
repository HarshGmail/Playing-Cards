import type { CsvCell } from '@/lib/csv/encode';
import type { CursorValue, SortCursor } from './cursor';
import type { SortOrder } from './dictionary';
import type { ExportRecord, RowPosition } from './records';

export interface SortPlan {
  column: string;
  order: SortOrder;
}

interface SortKey {
  value: CursorValue;
  position: RowPosition;
}

const ASCENDING = 1;
const DESCENDING = -1;

export function cursorValueOf(cell: CsvCell): CursorValue {
  return cell === undefined || cell === '' ? null : cell;
}

function keyOf(record: ExportRecord, sort: SortPlan): SortKey {
  return { value: cursorValueOf(record.values[sort.column]), position: record.position };
}

function comparableOf(value: CursorValue): string | number | null {
  if (value === null || value === '') return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

function compareComparable(left: string | number, right: string | number): number {
  if (typeof left === 'number' && typeof right === 'number') return left - right;
  const leftText = String(left);
  const rightText = String(right);
  if (leftText === rightText) return 0;
  return leftText < rightText ? -1 : 1;
}

function compareValues(left: CursorValue, right: CursorValue, order: SortOrder): number {
  const leftComparable = comparableOf(left);
  const rightComparable = comparableOf(right);
  if (leftComparable === null || rightComparable === null) {
    if (leftComparable === rightComparable) return 0;
    return leftComparable === null ? 1 : -1;
  }
  const direction = order === 'asc' ? ASCENDING : DESCENDING;
  return direction * compareComparable(leftComparable, rightComparable);
}

function comparePositions(left: RowPosition, right: RowPosition): number {
  if (left.matchId !== right.matchId) return left.matchId < right.matchId ? -1 : 1;
  return left.index - right.index;
}

function compareKeys(left: SortKey, right: SortKey, order: SortOrder): number {
  return (
    compareValues(left.value, right.value, order) ||
    comparePositions(left.position, right.position)
  );
}

export function sortRecords(records: ExportRecord[], sort: SortPlan): ExportRecord[] {
  return [...records].sort((left, right) =>
    compareKeys(keyOf(left, sort), keyOf(right, sort), sort.order)
  );
}

export function recordsAfter(
  sorted: ExportRecord[],
  sort: SortPlan,
  cursor: SortCursor | null
): ExportRecord[] {
  if (cursor === null) return sorted;
  const cursorKey: SortKey = {
    value: cursor.value,
    position: { matchId: cursor.matchId, index: cursor.index },
  };
  return sorted.filter((record) => compareKeys(keyOf(record, sort), cursorKey, sort.order) > 0);
}

export function sortCursorOf(record: ExportRecord, sort: SortPlan): SortCursor {
  const key = keyOf(record, sort);
  return {
    column: sort.column,
    order: sort.order,
    value: key.value,
    matchId: key.position.matchId,
    index: key.position.index,
  };
}
