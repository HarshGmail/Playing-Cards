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
import { decodeCursor, encodeCursor, type PageCursor } from './cursor';
import {
  DatasetKey,
  headersOf,
  MATCH_FILTERABLE_DATASETS,
  MATCH_SCOPED_DATASETS,
} from './dictionary';
import { gameKeyMatchesFilter } from './gameFilter';
import {
  buildExportScope,
  fetchMatchBatch,
  fetchScopedMatches,
  matchIsInScope,
  matchGameKey,
  type ExportScope,
} from './scope';
import {
  CsvRow,
  IdentityMap,
  idOf,
  matchRow,
  milestoneRows,
  moveQualityRows,
  onlineDealRow,
  onlineMoveRows,
  playerStatsRows,
  recordRows,
  roundScoreRow,
  standingRows,
} from './rows';

export interface ExportRequest {
  viewerId: string;
  dataset: DatasetKey;
  game: string;
  matchId: string | null;
  since: Date | null;
  limit: number;
  cursor: string | null;
}

export interface ExportPage {
  csv: string;
  nextCursor: string | null;
  rows: number;
}

interface RowsPage {
  rows: CsvRow[];
  nextCursor: string | null;
}

const MATCH_BATCH_SIZE = 20;
const MATCH_NOT_FOUND_MESSAGE = 'Match not found, or you cannot view it.';

function appendRows(rowsByMatch: Map<string, CsvRow[]>, matchId: string, rows: CsvRow[]): void {
  rowsByMatch.set(matchId, [...(rowsByMatch.get(matchId) ?? []), ...rows]);
}

async function loadScoresForMatches(matchIds: string[]): Promise<Score[]> {
  if (matchIds.length === 0) return [];
  const scoresCol = await getScores();
  return scoresCol
    .find({ matchId: { $in: matchIds } })
    .sort({ matchId: 1, round: 1 })
    .toArray();
}

async function loadOnlineRoundsForMatches(matchIds: string[]): Promise<OnlineShowdownRound[]> {
  if (matchIds.length === 0) return [];
  const roundsCol = await getOnlineShowdownRounds();
  return roundsCol
    .find({ matchId: { $in: matchIds } })
    .sort({ matchId: 1, dealNumber: 1 })
    .toArray();
}

function groupRoundsByMatch(rounds: OnlineShowdownRound[]): Map<string, OnlineShowdownRound[]> {
  const grouped = new Map<string, OnlineShowdownRound[]>();
  for (const round of rounds)
    grouped.set(round.matchId, [...(grouped.get(round.matchId) ?? []), round]);
  return grouped;
}

async function standingsRowsByMatch(matches: Match[]): Promise<Map<string, CsvRow[]>> {
  const identities = await loadIdentities(
    matches.flatMap((match) => (match.standings ?? []).map((row) => row.playerId))
  );
  return new Map(matches.map((match) => [idOf(match), standingRows(match, identities)]));
}

async function roundRowsByMatch(matchIds: string[]): Promise<Map<string, CsvRow[]>> {
  const scores = await loadScoresForMatches(matchIds);
  const identities = await loadIdentities(scores.map((score) => score.playerId));
  const rowsByMatch = new Map<string, CsvRow[]>();
  for (const score of scores)
    appendRows(rowsByMatch, score.matchId, [roundScoreRow(score, identities)]);
  return rowsByMatch;
}

async function onlineRowsByMatch(
  dataset: 'online_deals' | 'online_moves' | 'move_quality',
  matches: Match[]
): Promise<Map<string, CsvRow[]>> {
  const rounds = await loadOnlineRoundsForMatches(matches.map(idOf));
  const identities = await loadIdentities(
    rounds.flatMap((round) => round.players.map((player) => player.userId))
  );
  const rowsByMatch = new Map<string, CsvRow[]>();
  if (dataset === 'online_deals') {
    for (const round of rounds)
      appendRows(rowsByMatch, round.matchId, [onlineDealRow(round, identities)]);
  }
  if (dataset === 'online_moves') {
    for (const round of rounds)
      appendRows(rowsByMatch, round.matchId, onlineMoveRows(round, identities));
  }
  if (dataset === 'move_quality') {
    const roundsByMatch = groupRoundsByMatch(rounds);
    for (const match of matches) {
      const matchId = idOf(match);
      const qualities = matchMoveQuality(roundsByMatch.get(matchId) ?? []);
      rowsByMatch.set(matchId, moveQualityRows(matchId, qualities, identities));
    }
  }
  return rowsByMatch;
}

async function matchRowsFor(
  dataset: DatasetKey,
  matches: Match[],
  viewerId: string
): Promise<Map<string, CsvRow[]>> {
  switch (dataset) {
    case 'matches':
      return new Map(matches.map((match) => [idOf(match), [matchRow(match, viewerId)]]));
    case 'standings':
      return standingsRowsByMatch(matches);
    case 'rounds':
      return roundRowsByMatch(matches.map(idOf));
    case 'online_deals':
    case 'online_moves':
    case 'move_quality':
      return onlineRowsByMatch(dataset, matches);
    default:
      return new Map();
  }
}

async function pageMatchRows(
  scope: ExportScope,
  dataset: DatasetKey,
  limit: number,
  cursor: PageCursor
): Promise<RowsPage> {
  const rows: CsvRow[] = [];
  let fromMatchId = cursor.matchId;
  while (true) {
    const batch = await fetchMatchBatch(scope, fromMatchId, MATCH_BATCH_SIZE);
    const rowsByMatch = await matchRowsFor(dataset, batch.matches, scope.viewerId);
    for (const match of batch.matches) {
      const matchId = idOf(match);
      const matchRows = rowsByMatch.get(matchId) ?? [];
      const firstIndex = matchId === cursor.matchId ? cursor.index : 0;
      for (let index = firstIndex; index < matchRows.length; index += 1) {
        if (rows.length === limit) return { rows, nextCursor: encodeCursor({ matchId, index }) };
        rows.push(matchRows[index]);
      }
    }
    if (batch.nextMatchId === null) return { rows, nextCursor: null };
    if (rows.length === limit) {
      return { rows, nextCursor: encodeCursor({ matchId: batch.nextMatchId, index: 0 }) };
    }
    fromMatchId = batch.nextMatchId;
  }
}

async function recordRowsFor(scope: ExportScope): Promise<CsvRow[]> {
  const matches = (await fetchScopedMatches(scope)).filter((match) =>
    gameKeyMatchesFilter(matchGameKey(match), scope.game)
  );
  const booksByGame = await loadRecordBooksByGame(matches);
  const books = Array.from(booksByGame);
  const holderIds = books.flatMap(([, book]) =>
    [...book.matchWins.records, ...book.gameWins.records].map((record) => record.holder.playerId)
  );
  const identities: IdentityMap = await loadIdentities(holderIds);
  return books.flatMap(([gameKey, book]) => [
    ...recordRows(gameKey, 'matchWins', book.matchWins.records, identities),
    ...recordRows(gameKey, 'gameWins', book.gameWins.records, identities),
  ]);
}

async function wholeRowsFor(dataset: DatasetKey, scope: ExportScope): Promise<CsvRow[]> {
  if (dataset === 'records') return recordRowsFor(scope);
  const playerStatsCol = await getPlayerStats();
  const stats = await playerStatsCol.findOne({ userId: scope.viewerId });
  if (dataset === 'milestones') return milestoneRows(stats?.milestones ?? []);
  return playerStatsRows(stats, scope.game, new Date());
}

async function pageWholeRows(
  scope: ExportScope,
  dataset: DatasetKey,
  limit: number,
  cursor: PageCursor
): Promise<RowsPage> {
  const allRows = await wholeRowsFor(dataset, scope);
  const end = cursor.index + limit;
  return {
    rows: allRows.slice(cursor.index, end),
    nextCursor: end < allRows.length ? encodeCursor({ matchId: null, index: end }) : null,
  };
}

export async function exportData(request: ExportRequest): Promise<ExportPage> {
  if (request.matchId !== null && !ObjectId.isValid(request.matchId)) {
    throw new McpToolError(MATCH_NOT_FOUND_MESSAGE);
  }
  const cursor = decodeCursor(request.cursor);
  const scope = await buildExportScope(request);
  const matchFilterApplies =
    MATCH_FILTERABLE_DATASETS.has(request.dataset) && request.matchId !== null;
  if (matchFilterApplies && !(await matchIsInScope(scope)))
    throw new McpToolError(MATCH_NOT_FOUND_MESSAGE);

  const page = MATCH_SCOPED_DATASETS.has(request.dataset)
    ? await pageMatchRows(scope, request.dataset, request.limit, cursor)
    : await pageWholeRows(scope, request.dataset, request.limit, cursor);

  const headers = headersOf(request.dataset);
  return {
    csv: toCsv(
      headers,
      page.rows.map((row) => headers.map((header) => row[header] ?? ''))
    ),
    nextCursor: page.nextCursor,
    rows: page.rows.length,
  };
}
