import { ObjectId } from 'mongodb';
import { toCsv } from '@/lib/csv/encode';
import {
  getOnlineShowdownRounds,
  getPlayerStats,
  getScores,
  type Match,
  type OnlineShowdownRound,
  type Score,
} from '@/lib/db/collections';
import { matchMoveQuality } from '@/lib/domain/moveQuality';
import { loadRecordBooksByGame } from '@/lib/stats/fastestRecords';
import { loadIdentities } from '@/lib/stats/identities';
import { McpToolError } from '@/lib/mcp/errors';
import { aggregateHeaders, aggregateRows } from './aggregate';
import { decodeCursor, decodeSortCursor, encodeCursor, encodeSortCursor, type PageCursor } from './cursor';
import {
  DatasetKey,
  MATCH_FILTERABLE_DATASETS,
  MATCH_SCOPED_DATASETS,
  ONLINE_MOVE_REGRET_COLUMN,
} from './dictionary';
import { recordPasses } from './filters';
import {
  buildExportScope,
  fetchMatchBatch,
  fetchScopedMatches,
  matchGameKey,
  matchIsInScope,
  type ExportScope,
} from './scope';
import {
  matchDraft,
  moveDrafts,
  moveQualityDrafts,
  ownRowDrafts,
  dealDraft,
  fastestRecordDrafts,
  positioned,
  regretByTurnOf,
  scoreDraft,
  standingDrafts,
  WHOLE_ROWS_MATCH_ID,
  type ExportRecord,
  type RecordDraft,
} from './records';
import {
  gamesOf,
  MATCH_NOT_FOUND_MESSAGE,
  MAX_SCAN_ROWS,
  planExport,
  scanLimitMessage,
  type ExportPlan,
  type ExportRequest,
} from './query';
import { recordsAfter, sortCursorOf, sortRecords, type SortPlan } from './sortPage';
import { idOf, milestoneRows, playerStatsRows, type CsvRow, type IdentityMap } from './rows';

export type { ExportRequest } from './query';

export interface ExportPage {
  csv: string;
  nextCursor: string | null;
  rows: number;
}

interface RecordsPage {
  records: ExportRecord[];
  nextCursor: string | null;
}

interface RecordLoading {
  viewerId: string;
  subjectId: string;
  withRegret: boolean;
}

type OnlineDataset = 'online_deals' | 'online_moves' | 'move_quality';

const MATCH_BATCH_SIZE = 20;

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const bucket = grouped.get(key);
    if (bucket) bucket.push(item);
    else grouped.set(key, [item]);
  }
  return grouped;
}

function recordsByMatch(
  matches: Match[],
  draftsOf: (match: Match) => RecordDraft[]
): Map<string, ExportRecord[]> {
  return new Map(
    matches.map((match): [string, ExportRecord[]] => [
      idOf(match),
      positioned(idOf(match), draftsOf(match)),
    ])
  );
}

async function loadScores(matchIds: string[]): Promise<Score[]> {
  if (matchIds.length === 0) return [];
  const scoresCol = await getScores();
  return scoresCol
    .find({ matchId: { $in: matchIds } })
    .sort({ matchId: 1, round: 1 })
    .toArray();
}

async function loadOnlineRounds(matchIds: string[]): Promise<OnlineShowdownRound[]> {
  if (matchIds.length === 0) return [];
  const roundsCol = await getOnlineShowdownRounds();
  return roundsCol
    .find({ matchId: { $in: matchIds } })
    .sort({ matchId: 1, dealNumber: 1 })
    .toArray();
}

async function roundRecordsByMatch(matches: Match[]): Promise<Map<string, ExportRecord[]>> {
  const scores = await loadScores(matches.map(idOf));
  const identities = await loadIdentities(scores.map((score) => score.playerId));
  const scoresByMatch = groupBy(scores, (score) => score.matchId);
  return recordsByMatch(matches, (match) =>
    (scoresByMatch.get(idOf(match)) ?? []).map((score) =>
      scoreDraft(score, identities, matchGameKey(match))
    )
  );
}

async function standingRecordsByMatch(matches: Match[]): Promise<Map<string, ExportRecord[]>> {
  const identities = await loadIdentities(
    matches.flatMap((match) => (match.standings ?? []).map((row) => row.playerId))
  );
  return recordsByMatch(matches, (match) => standingDrafts(match, identities));
}

async function onlineRecordsByMatch(
  dataset: OnlineDataset,
  matches: Match[],
  withRegret: boolean
): Promise<Map<string, ExportRecord[]>> {
  const rounds = await loadOnlineRounds(matches.map(idOf));
  const identities = await loadIdentities(
    rounds.flatMap((round) => round.players.map((player) => player.userId))
  );
  const roundsByMatch = groupBy(rounds, (round) => round.matchId);
  return recordsByMatch(matches, (match) => {
    const matchId = idOf(match);
    const matchRounds = roundsByMatch.get(matchId) ?? [];
    if (dataset === 'move_quality') {
      return moveQualityDrafts(matchId, matchMoveQuality(matchRounds), identities);
    }
    if (dataset === 'online_deals') return matchRounds.map((round) => dealDraft(round, identities));
    return matchRounds.flatMap((round) =>
      moveDrafts(round, identities, withRegret ? regretByTurnOf(round) : null)
    );
  });
}

async function recordsForMatches(
  dataset: DatasetKey,
  matches: Match[],
  loading: RecordLoading
): Promise<Map<string, ExportRecord[]>> {
  switch (dataset) {
    case 'matches':
      return recordsByMatch(matches, (match) => [
        matchDraft(match, loading.viewerId, loading.subjectId),
      ]);
    case 'standings':
      return standingRecordsByMatch(matches);
    case 'rounds':
      return roundRecordsByMatch(matches);
    case 'online_deals':
    case 'online_moves':
    case 'move_quality':
      return onlineRecordsByMatch(dataset, matches, loading.withRegret);
    default:
      return new Map();
  }
}

async function fastestRecordRecords(scope: ExportScope): Promise<ExportRecord[]> {
  const matches = await fetchScopedMatches(scope);
  const booksByGame = Array.from(await loadRecordBooksByGame(matches));
  const holderIds = booksByGame.flatMap(([, book]) =>
    [...book.matchWins.records, ...book.gameWins.records].map((record) => record.holder.playerId)
  );
  const identities: IdentityMap = await loadIdentities(holderIds);
  return positioned(
    WHOLE_ROWS_MATCH_ID,
    booksByGame.flatMap(([gameKey, book]) => [
      ...fastestRecordDrafts(gameKey, 'matchWins', book.matchWins.records, identities),
      ...fastestRecordDrafts(gameKey, 'gameWins', book.gameWins.records, identities),
    ])
  );
}

async function wholeRecordsFor(dataset: DatasetKey, scope: ExportScope): Promise<ExportRecord[]> {
  if (dataset === 'records') return fastestRecordRecords(scope);
  const playerStatsCol = await getPlayerStats();
  const stats = await playerStatsCol.findOne({ userId: scope.viewerId });
  const rows: CsvRow[] =
    dataset === 'milestones'
      ? milestoneRows(stats?.milestones ?? [])
      : playerStatsRows(stats, scope.games, new Date());
  return positioned(WHOLE_ROWS_MATCH_ID, ownRowDrafts(rows, scope.viewerId));
}

function renderPage(headers: string[], records: ExportRecord[], nextCursor: string | null): ExportPage {
  return {
    csv: toCsv(
      headers,
      records.map((record) => headers.map((header) => record.values[header] ?? ''))
    ),
    nextCursor,
    rows: records.length,
  };
}

async function pageMatchRecords(
  scope: ExportScope,
  dataset: DatasetKey,
  plan: ExportPlan,
  loading: RecordLoading,
  limit: number,
  cursor: PageCursor
): Promise<RecordsPage> {
  const records: ExportRecord[] = [];
  let fromMatchId = cursor.matchId;
  while (true) {
    const batch = await fetchMatchBatch(scope, fromMatchId, MATCH_BATCH_SIZE);
    const recordsOfBatch = await recordsForMatches(dataset, batch.matches, loading);
    for (const match of batch.matches) {
      const matchId = idOf(match);
      const matchRecords = recordsOfBatch.get(matchId) ?? [];
      const firstIndex = matchId === cursor.matchId ? cursor.index : 0;
      for (let index = firstIndex; index < matchRecords.length; index += 1) {
        const record = matchRecords[index];
        if (!recordPasses(record, plan)) continue;
        if (records.length === limit) {
          return { records, nextCursor: encodeCursor({ matchId, index }) };
        }
        records.push(record);
      }
    }
    if (batch.nextMatchId === null) return { records, nextCursor: null };
    if (records.length === limit) {
      return { records, nextCursor: encodeCursor({ matchId: batch.nextMatchId, index: 0 }) };
    }
    fromMatchId = batch.nextMatchId;
  }
}

async function pageWholeRecords(
  scope: ExportScope,
  dataset: DatasetKey,
  plan: ExportPlan,
  limit: number,
  cursor: PageCursor
): Promise<RecordsPage> {
  const allRecords = (await wholeRecordsFor(dataset, scope)).filter((record) =>
    recordPasses(record, plan)
  );
  const end = cursor.index + limit;
  return {
    records: allRecords.slice(cursor.index, end),
    nextCursor: end < allRecords.length ? encodeCursor({ matchId: null, index: end }) : null,
  };
}

async function collectRecords(
  dataset: DatasetKey,
  scope: ExportScope,
  plan: ExportPlan,
  loading: RecordLoading
): Promise<ExportRecord[]> {
  const collected: ExportRecord[] = [];
  let scanned = 0;
  const admit = (records: ExportRecord[]): void => {
    scanned += records.length;
    if (scanned > MAX_SCAN_ROWS) throw new McpToolError(scanLimitMessage());
    for (const record of records) {
      if (recordPasses(record, plan)) collected.push(record);
    }
  };
  if (!MATCH_SCOPED_DATASETS.has(dataset)) {
    admit(await wholeRecordsFor(dataset, scope));
    return collected;
  }
  let fromMatchId: string | null = null;
  while (true) {
    const batch = await fetchMatchBatch(scope, fromMatchId, MATCH_BATCH_SIZE);
    const recordsOfBatch = await recordsForMatches(dataset, batch.matches, loading);
    for (const match of batch.matches) admit(recordsOfBatch.get(idOf(match)) ?? []);
    if (batch.nextMatchId === null) return collected;
    fromMatchId = batch.nextMatchId;
  }
}

async function pagePage(
  request: ExportRequest,
  scope: ExportScope,
  plan: ExportPlan,
  loading: RecordLoading
): Promise<ExportPage> {
  const cursor = decodeCursor(request.cursor);
  const page = MATCH_SCOPED_DATASETS.has(request.dataset)
    ? await pageMatchRecords(scope, request.dataset, plan, loading, request.limit, cursor)
    : await pageWholeRecords(scope, request.dataset, plan, request.limit, cursor);
  return renderPage(plan.headers, page.records, page.nextCursor);
}

async function sortedPage(
  request: ExportRequest,
  scope: ExportScope,
  plan: ExportPlan,
  loading: RecordLoading,
  sort: SortPlan
): Promise<ExportPage> {
  const cursor = request.cursor === null ? null : decodeSortCursor(request.cursor, sort);
  const sorted = sortRecords(
    await collectRecords(request.dataset, scope, plan, loading),
    sort
  );
  const remaining = recordsAfter(sorted, sort, cursor);
  const page = remaining.slice(0, request.limit);
  const nextCursor =
    remaining.length > request.limit
      ? encodeSortCursor(sortCursorOf(page[request.limit - 1], sort))
      : null;
  return renderPage(plan.headers, page, nextCursor);
}

async function aggregatePage(
  request: ExportRequest,
  scope: ExportScope,
  plan: ExportPlan,
  loading: RecordLoading,
  aggregation: NonNullable<ExportPlan['aggregation']>
): Promise<ExportPage> {
  const records = await collectRecords(request.dataset, scope, plan, loading);
  const headers = aggregateHeaders(aggregation.groupBy, aggregation.aggregates);
  const rows = aggregateRows(
    records.map((record) => record.values),
    aggregation.groupBy,
    aggregation.aggregates
  );
  return {
    csv: toCsv(headers, rows.map((row) => headers.map((header) => row[header] ?? ''))),
    nextCursor: null,
    rows: rows.length,
  };
}

export async function exportData(request: ExportRequest): Promise<ExportPage> {
  if (request.matchId !== null && !ObjectId.isValid(request.matchId)) {
    throw new McpToolError(MATCH_NOT_FOUND_MESSAGE);
  }
  const plan = await planExport(request);
  const scope = await buildExportScope({
    viewerId: request.viewerId,
    games: gamesOf(request.game),
    matchId: request.matchId,
    matchIds: plan.matchIds,
    since: request.since,
    until: plan.until,
    participantIds: plan.participantIds,
    unmatched: plan.unmatched,
  });
  if (
    request.matchId !== null &&
    MATCH_FILTERABLE_DATASETS.has(request.dataset) &&
    !(await matchIsInScope(scope))
  ) {
    throw new McpToolError(MATCH_NOT_FOUND_MESSAGE);
  }
  const loading: RecordLoading = {
    viewerId: request.viewerId,
    subjectId: plan.subjectId,
    withRegret: plan.referencedColumns.has(ONLINE_MOVE_REGRET_COLUMN),
  };
  if (plan.aggregation !== null) {
    return aggregatePage(request, scope, plan, loading, plan.aggregation);
  }
  if (plan.sort !== null) return sortedPage(request, scope, plan, loading, plan.sort);
  return pagePage(request, scope, plan, loading);
}
