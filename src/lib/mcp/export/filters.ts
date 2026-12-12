import type { CsvCell } from '@/lib/csv/encode';
import type { ExportPlan, RangeFilter } from './query';
import type { ExportRecord } from './records';

const SHOW_OUTCOME_PREFIX = 'show_';

function involvesPlayer(record: ExportRecord, playerId: string | null): boolean {
  return playerId === null || record.participantIds.includes(playerId);
}

function outcomePasses(record: ExportRecord, plan: ExportPlan): boolean {
  if (plan.outcome === null) return true;
  if (record.outcome !== plan.outcome) return false;
  const restrictsToPlayerShows = plan.outcome.startsWith(SHOW_OUTCOME_PREFIX);
  if (!restrictsToPlayerShows || plan.playerId === null) return true;
  return record.showerId === plan.playerId;
}

function rangePasses(cell: CsvCell, range: RangeFilter): boolean {
  if (typeof cell !== 'number') return false;
  return (range.from === null || cell >= range.from) && (range.to === null || cell <= range.to);
}

export function recordPasses(record: ExportRecord, plan: ExportPlan): boolean {
  return (
    involvesPlayer(record, plan.playerId) &&
    outcomePasses(record, plan) &&
    plan.ranges.every((range) => rangePasses(record.values[range.column], range))
  );
}
