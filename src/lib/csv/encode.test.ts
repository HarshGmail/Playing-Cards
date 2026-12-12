import { describe, it, expect } from 'vitest';
import { csvField, csvRow, toCsv } from './encode';

describe('csvField', () => {
  it('leaves plain text unquoted', () => {
    expect(csvField('alice')).toBe('alice');
  });

  it('quotes a field that contains a comma', () => {
    expect(csvField('Card night, round 2')).toBe('"Card night, round 2"');
  });

  it('quotes and doubles inner double quotes', () => {
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
  });

  it('quotes a field that is only a quote character', () => {
    expect(csvField('"')).toBe('""""');
  });

  it('quotes fields containing line feeds and carriage returns', () => {
    expect(csvField('line one\nline two')).toBe('"line one\nline two"');
    expect(csvField('windows\r\nline')).toBe('"windows\r\nline"');
  });

  it('keeps spaces and unicode unquoted', () => {
    expect(csvField('Zoë  Ng')).toBe('Zoë  Ng');
  });

  it('writes null and undefined as empty fields', () => {
    expect(csvField(null)).toBe('');
    expect(csvField(undefined)).toBe('');
  });

  it('writes numbers and booleans as text', () => {
    expect(csvField(0)).toBe('0');
    expect(csvField(-3.5)).toBe('-3.5');
    expect(csvField(true)).toBe('true');
    expect(csvField(false)).toBe('false');
  });

  it('keeps an empty string as an empty field', () => {
    expect(csvField('')).toBe('');
  });
});

describe('csvRow', () => {
  it('joins cells with commas and quotes only the cells that need it', () => {
    expect(csvRow(['a', 'b,c', null, 7])).toBe('a,"b,c",,7');
  });
});

describe('toCsv', () => {
  it('writes a header line followed by one line per row, using LF endings', () => {
    expect(
      toCsv(
        ['match_id', 'name'],
        [
          ['m1', 'Friday, late'],
          ['m2', 'Sunday'],
        ]
      )
    ).toBe('match_id,name\nm1,"Friday, late"\nm2,Sunday');
  });

  it('returns only the header when there are no rows', () => {
    expect(toCsv(['a', 'b'], [])).toBe('a,b');
  });

  it('never emits a bare carriage return outside quoted fields', () => {
    const csv = toCsv(['x'], [['one'], ['two']]);
    expect(csv.includes('\r')).toBe(false);
  });
});
