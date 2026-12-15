export const PHONE_HAND_ROW_CAPACITY = 6;
export const LAPTOP_HAND_ROW_CAPACITY = 10;

export interface VerticalSpan {
  top: number;
  bottom: number;
}

export function splitHandIntoRows<T>(cards: readonly T[], maxPerRow: number): T[][] {
  if (cards.length === 0) return [];
  if (cards.length <= maxPerRow) return [[...cards]];

  const rowCount = Math.ceil(cards.length / maxPerRow);
  const baseRowSize = Math.floor(cards.length / rowCount);
  const extraCards = cards.length % rowCount;

  const rows: T[][] = [];
  let start = 0;
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
    const rowSize = baseRowSize + (rowIndex < extraCards ? 1 : 0);
    rows.push(cards.slice(start, start + rowSize));
    start += rowSize;
  }
  return rows;
}

export function replaceHandRow<T>(rows: readonly T[][], rowIndex: number, reordered: T[]): T[] {
  return rows.flatMap((row, index) => (index === rowIndex ? reordered : row));
}

function removeFirst<T>(items: readonly T[], item: T): T[] {
  const index = items.indexOf(item);
  return [...items.slice(0, index), ...items.slice(index + 1)];
}

function insertAt<T>(items: readonly T[], index: number, item: T): T[] {
  const clampedIndex = Math.min(Math.max(index, 0), items.length);
  return [...items.slice(0, clampedIndex), item, ...items.slice(clampedIndex)];
}

export function moveCardBetweenRows<T>(
  order: readonly T[],
  card: T,
  fromRow: number,
  toRow: number,
  toIndex: number,
  capacity: number
): T[] {
  const rows = splitHandIntoRows(order, capacity);
  const source = rows[fromRow];
  const target = rows[toRow];
  if (!source?.includes(card) || !target?.length) return [...order];

  const sourceWithoutCard = removeFirst(source, card);
  if (fromRow === toRow) {
    rows[fromRow] = insertAt(sourceWithoutCard, toIndex, card);
    return rows.flat();
  }

  const pushedCard = target[target.length - 1];
  rows[fromRow] = [...sourceWithoutCard, pushedCard];
  rows[toRow] = insertAt(target.slice(0, -1), toIndex, card);
  return rows.flat();
}

export function rowIndexAtY(
  y: number,
  spans: readonly (VerticalSpan | null)[],
  paddingPx: number
): number | null {
  const index = spans.findIndex(
    (span) => span !== null && y >= span.top - paddingPx && y <= span.bottom + paddingPx
  );
  return index === -1 ? null : index;
}

export function insertionIndexAtX(x: number, cardCentresX: readonly number[]): number {
  return cardCentresX.filter((centre) => centre < x).length;
}
