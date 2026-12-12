export const PHONE_HAND_ROW_CAPACITY = 7;
export const LAPTOP_HAND_ROW_CAPACITY = 10;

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
