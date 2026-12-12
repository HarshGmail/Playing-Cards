import type { Match, OnlineShowdownRound, Score } from '@/lib/db/collections';
import { moveQualityForRound, type PlayerMoveQuality } from '@/lib/domain/moveQuality';
import { parseMove, type MovePick } from '@/lib/domain/onlineShowdownHistory';
import type { FastestRecord, RecordKind } from '@/lib/domain/fastestRecords';
import {
  idOf,
  matchRow,
  moveQualityRow,
  onlineDealRow,
  onlineMoveRow,
  recordRow,
  roundScoreRow,
  sortedStandingsOf,
  standingRow,
  type CsvRow,
  type IdentityMap,
} from './rows';

export const WHOLE_ROWS_MATCH_ID = '';

const FIRST_PLACE = 1;
const MOVE_OUTCOME_BY_PICK: Record<MovePick, string> = {
  show: 'show',
  open: 'pick_open',
  closed: 'pick_closed',
  none: 'no_pick',
};

export interface RowPosition {
  matchId: string;
  index: number;
}

export interface ExportRecord {
  position: RowPosition;
  values: CsvRow;
  participantIds: string[];
  showerId: string | null;
  outcome: string | null;
}

export type RecordDraft = Omit<ExportRecord, 'position'>;

export function positioned(matchId: string, drafts: RecordDraft[]): ExportRecord[] {
  return drafts.map((draft, index) => ({ ...draft, position: { matchId, index } }));
}

export function matchOutcomeFor(match: Match, userId: string): string | null {
  const standing = (match.standings ?? []).find((row) => row.playerId === userId);
  if (!standing) return null;
  if (standing.isDnf) return 'dnf';
  if (match.status !== 'ended') return null;
  return standing.position === FIRST_PLACE ? 'won' : 'lost';
}

function dealOutcomeOf(round: OnlineShowdownRound): string {
  if (!round.show) return 'no_show';
  return round.show.correct ? 'show_correct' : 'show_wrong';
}

export function regretByTurnOf(round: OnlineShowdownRound): Map<number, number> {
  const quality = moveQualityForRound(round);
  return new Map((quality?.turns ?? []).map((turn): [number, number] => [turn.turnIndex, turn.regret]));
}

export function matchDraft(match: Match, viewerId: string, subjectId: string): RecordDraft {
  return {
    values: matchRow(match, viewerId),
    participantIds: match.roster.map((entry) => entry.userId),
    showerId: null,
    outcome: matchOutcomeFor(match, subjectId),
  };
}

export function standingDrafts(match: Match, identities: IdentityMap): RecordDraft[] {
  const matchId = idOf(match);
  return sortedStandingsOf(match).map((row) => ({
    values: standingRow(matchId, row, identities),
    participantIds: [row.playerId],
    showerId: null,
    outcome: null,
  }));
}

export function scoreDraft(score: Score, identities: IdentityMap, gameKey: string): RecordDraft {
  return {
    values: { ...roundScoreRow(score, identities), game: gameKey },
    participantIds: [score.playerId],
    showerId: null,
    outcome: null,
  };
}

export function dealDraft(round: OnlineShowdownRound, identities: IdentityMap): RecordDraft {
  return {
    values: onlineDealRow(round, identities),
    participantIds: round.players.map((player) => player.userId),
    showerId: round.show?.userId ?? null,
    outcome: dealOutcomeOf(round),
  };
}

export function moveDrafts(
  round: OnlineShowdownRound,
  identities: IdentityMap,
  regretByTurn: Map<number, number> | null
): RecordDraft[] {
  return round.moves.map((move, moveIndex) => {
    const parsed = parseMove(move);
    const actor = round.players.find((player) => player.seat === parsed.seat);
    const regret = regretByTurn === null ? undefined : (regretByTurn.get(moveIndex) ?? null);
    return {
      values: onlineMoveRow(round, move, moveIndex, identities, regret),
      participantIds: actor ? [actor.userId] : [],
      showerId: null,
      outcome: MOVE_OUTCOME_BY_PICK[parsed.pick],
    };
  });
}

export function moveQualityDrafts(
  matchId: string,
  qualities: PlayerMoveQuality[],
  identities: IdentityMap
): RecordDraft[] {
  return qualities.map((quality) => ({
    values: moveQualityRow(matchId, quality, identities),
    participantIds: [quality.userId],
    showerId: null,
    outcome: null,
  }));
}

export function fastestRecordDrafts(
  gameKey: string,
  kind: RecordKind,
  records: FastestRecord[],
  identities: IdentityMap
): RecordDraft[] {
  return records.map((record) => ({
    values: recordRow(gameKey, kind, record, identities),
    participantIds: [record.holder.playerId],
    showerId: null,
    outcome: null,
  }));
}

export function ownRowDrafts(rows: CsvRow[], viewerId: string): RecordDraft[] {
  return rows.map((values) => ({
    values,
    participantIds: [viewerId],
    showerId: null,
    outcome: null,
  }));
}
