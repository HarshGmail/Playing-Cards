import { toCsv } from '@/lib/csv/encode';
import {
  acceptedFiltersOf,
  DATASET_KEYS,
  DATASET_OUTCOMES,
  optionalColumnsOf,
} from './dictionary';

export const DESCRIBE_FILTERS_HEADERS = ['dataset', 'filters', 'outcomes', 'optional_columns'];

const LIST_SEPARATOR = '|';

export function describeFiltersCsv(): string {
  const rows = DATASET_KEYS.map((dataset) => [
    dataset,
    acceptedFiltersOf(dataset).join(LIST_SEPARATOR),
    (DATASET_OUTCOMES[dataset] ?? []).join(LIST_SEPARATOR),
    optionalColumnsOf(dataset)
      .map((definition) => definition.name)
      .join(LIST_SEPARATOR),
  ]);
  return toCsv(DESCRIBE_FILTERS_HEADERS, rows);
}
