export type CsvCell = string | number | boolean | null | undefined;

const FIELD_SEPARATOR = ',';
const ROW_SEPARATOR = '\n';
const QUOTE = '"';
const ESCAPED_QUOTE = '""';
const FIELDS_NEEDING_QUOTES = /[",\r\n]/;

export function csvField(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (!FIELDS_NEEDING_QUOTES.test(text)) return text;
  return `${QUOTE}${text.split(QUOTE).join(ESCAPED_QUOTE)}${QUOTE}`;
}

export function csvRow(cells: CsvCell[]): string {
  return cells.map(csvField).join(FIELD_SEPARATOR);
}

export function toCsv(headers: string[], rows: CsvCell[][]): string {
  return [csvRow(headers), ...rows.map(csvRow)].join(ROW_SEPARATOR);
}
