import { toCsv, type CsvCell } from '@/lib/csv/encode';
import type { LiveGameView } from '@/lib/live/engine';
import { actionIdFor } from './actionIds';
import type { PlayerName } from './context';

export const MAX_LEGAL_ROWS = 200;
const LEGAL_HEADERS = ['action_id', 'kind', 'cards', 'options'];
const LEGAL_CARD_KEYS = ['card', 'discard'];
const NO_VALUE = 'none';
const OPTION_SEPARATOR = ';';
const CARD_SEPARATOR = ' ';
const PATH_SEPARATOR = '.';

type Primitive = string | number | boolean | null;

function isPrimitive(value: unknown): value is Primitive {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function cellFor(value: Primitive): CsvCell {
  return value === null ? '' : value;
}

function flattenLeaves(value: unknown, path: string[], rows: CsvCell[][]): CsvCell[][] {
  const label = path.join(PATH_SEPARATOR);
  if (isPrimitive(value)) {
    rows.push([label, cellFor(value)]);
  } else if (Array.isArray(value) && value.every(isPrimitive)) {
    rows.push([label, value.filter((item) => item !== null).join(CARD_SEPARATOR)]);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => flattenLeaves(item, [...path, String(index)], rows));
  } else if (value !== undefined && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) flattenLeaves(child, [...path, key], rows);
  }
  return rows;
}

export function compactText(content: unknown): string {
  const json = JSON.stringify(content);
  const csv = toCsv(['field', 'value'], flattenLeaves(content, [], []));
  return csv.length < json.length ? csv : json;
}

function turnPlayerIdOf(table: unknown): string | null {
  if (table !== null && typeof table === 'object' && 'turnPlayerId' in table) {
    const turnPlayerId = table.turnPlayerId;
    return typeof turnPlayerId === 'string' ? turnPlayerId : null;
  }
  return null;
}

export function liveViewContent(
  view: LiveGameView<unknown>,
  viewerId: string,
  players: PlayerName[]
) {
  return {
    version: view.version,
    phase: view.phase,
    round_recorded: view.roundRecorded,
    spectators_see_hands: view.spectatorsSeeHands,
    your_turn: turnPlayerIdOf(view.table) === viewerId,
    players,
    demo: view.demo,
    table: view.table,
  };
}

function optionValue(value: unknown): string {
  return value === null || value === undefined ? NO_VALUE : String(value);
}

function describeAction(action: object) {
  const { type, ...fields } = action as Record<string, unknown>;
  const cards = LEGAL_CARD_KEYS.flatMap((key) => {
    const value = fields[key];
    if (typeof value === 'string') return [value];
    return Array.isArray(value) ? value.map(String) : [];
  });
  const options = Object.entries(fields)
    .filter(([key]) => !LEGAL_CARD_KEYS.includes(key))
    .map(([key, value]) => `${key}=${optionValue(value)}`);
  return {
    kind: String(type),
    cards: cards.join(CARD_SEPARATOR),
    options: options.join(OPTION_SEPARATOR),
  };
}

export function legalActionsResult(actions: readonly object[]) {
  const shown = actions.slice(0, MAX_LEGAL_ROWS);
  const rows: CsvCell[][] = shown.map((action) => {
    const described = describeAction(action);
    return [actionIdFor(action), described.kind, described.cards, described.options];
  });
  return {
    csv: toCsv(LEGAL_HEADERS, rows),
    total: actions.length,
    returned: shown.length,
    capped: actions.length > shown.length,
  };
}
