import { describe, it, expect } from 'vitest';
import { DATASET_KEYS } from './dictionary';
import { describeFiltersCsv } from './describeFilters';

function rowsOf(csv: string): Record<string, string[]> {
  const [, ...lines] = csv.split('\n');
  return Object.fromEntries(lines.map((line) => [line.split(',')[0], line.split(',')]));
}

describe('describeFiltersCsv', () => {
  it('starts with the dataset, filters, outcomes and optional_columns header', () => {
    expect(describeFiltersCsv().split('\n')[0]).toBe('dataset,filters,outcomes,optional_columns');
  });

  it('writes one row per dataset', () => {
    expect(describeFiltersCsv().split('\n')).toHaveLength(DATASET_KEYS.length + 1);
  });

  it('lists the filters and outcomes each dataset accepts', () => {
    const rows = rowsOf(describeFiltersCsv());

    expect(rows.matches[1]).toContain('matchIds|until|player|opponent|outcome');
    expect(rows.matches[2]).toBe('won|lost|dnf');
    expect(rows.online_deals[2]).toBe('show_correct|show_wrong|no_show');
    expect(rows.rounds[1]).toContain('roundFrom|roundTo');
    expect(rows.rounds[1]).not.toContain('outcome');
  });

  it('lists the regret column that only online_moves offers', () => {
    const rows = rowsOf(describeFiltersCsv());

    expect(rows.online_moves[3]).toBe('regret');
    expect(rows.online_moves[1]).toContain('minRegret|maxRegret');
    expect(rows.move_quality[1]).toContain('minRegret|maxRegret');
  });

  it('gives player_stats only the game filter and milestones none', () => {
    const rows = rowsOf(describeFiltersCsv());

    expect(rows.player_stats[1]).toBe('game');
    expect(rows.milestones[1]).toBe('');
  });
});
