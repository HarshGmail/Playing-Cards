import { toCsv } from '@/lib/csv/encode';
import { DATASET_COLUMNS, DATASET_KEYS } from './dictionary';

export const DESCRIBE_HEADERS = ['dataset', 'column', 'type', 'meaning'];

export function describeDataCsv(): string {
  const rows = DATASET_KEYS.flatMap((dataset) =>
    DATASET_COLUMNS[dataset].map((definition) => [
      dataset,
      definition.name,
      definition.type,
      definition.meaning,
    ])
  );
  return toCsv(DESCRIBE_HEADERS, rows);
}
