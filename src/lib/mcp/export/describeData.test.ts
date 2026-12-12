import { describe, it, expect } from 'vitest';
import { DATASET_COLUMNS, DATASET_KEYS } from './dictionary';
import { describeDataCsv } from './describeData';

function parseLines(csv: string): string[] {
  return csv.split('\n');
}

describe('describeDataCsv', () => {
  it('starts with the dataset, column, type, meaning header', () => {
    expect(parseLines(describeDataCsv())[0]).toBe('dataset,column,type,meaning');
  });

  it('writes one row per column across every dataset', () => {
    const totalColumns = DATASET_KEYS.reduce(
      (sum, dataset) => sum + DATASET_COLUMNS[dataset].length,
      0
    );
    expect(parseLines(describeDataCsv())).toHaveLength(totalColumns + 1);
  });

  it('lists every dataset key', () => {
    const datasetsInCsv = new Set(
      parseLines(describeDataCsv())
        .slice(1)
        .map((line) => line.split(',')[0])
    );
    expect(Array.from(datasetsInCsv).sort()).toEqual([...DATASET_KEYS].sort());
  });

  it('gives every column a snake_case name, a type and a meaning, unique within its dataset', () => {
    for (const dataset of DATASET_KEYS) {
      const names = DATASET_COLUMNS[dataset].map((definition) => definition.name);
      expect(new Set(names).size).toBe(names.length);
      for (const definition of DATASET_COLUMNS[dataset]) {
        expect(definition.name).toMatch(/^[a-z_]+$/);
        expect(definition.type.length).toBeGreaterThan(0);
        expect(definition.meaning.length).toBeGreaterThan(0);
      }
    }
  });

  it('quotes a meaning that contains a comma', () => {
    expect(describeDataCsv()).toContain(
      'matches,your_role,text,"creator, player, spectator or viewer (friend of a player)"'
    );
  });
});
