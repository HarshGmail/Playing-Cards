import { describe, expect, it } from 'vitest';
import { actionIdFor } from './actionIds';
import { compactText, legalActionsResult, MAX_LEGAL_ROWS } from './format';

const SEVEN_CARDS = ['7H', '8H', '9H', 'TS', 'JD', 'QD', 'KS'];

describe('compactText', () => {
  it('keeps JSON when it is the shorter form', () => {
    expect(compactText({ a: 1, b: 2 })).toBe('{"a":1,"b":2}');
  });

  it('switches to key,value CSV when that is shorter', () => {
    const text = compactText({ cards: SEVEN_CARDS });

    expect(text).toBe('field,value\ncards,7H 8H 9H TS JD QD KS');
  });

  it('writes a missing value as a blank cell', () => {
    expect(compactText({ cards: SEVEN_CARDS, turnPlayerId: null, your_turn: false })).toContain('turnPlayerId,\n');
  });
});

describe('legalActionsResult', () => {
  it('lists each action with its id, kind, cards and options', () => {
    const action = { type: 'put-down', discard: ['9D', 'TS'], pick: null };
    const result = legalActionsResult([action]);

    expect(result.csv).toBe(`action_id,kind,cards,options\n${actionIdFor(action)},put-down,9D TS,pick=none`);
    expect(result.total).toBe(1);
    expect(result.capped).toBe(false);
  });

  it('caps the rows and says so', () => {
    const actions = Array.from({ length: MAX_LEGAL_ROWS + 25 }, (_, index) => ({ type: 'choose-colour', index }));
    const result = legalActionsResult(actions);

    expect(result.csv.split('\n')).toHaveLength(MAX_LEGAL_ROWS + 1);
    expect(result.total).toBe(MAX_LEGAL_ROWS + 25);
    expect(result.returned).toBe(MAX_LEGAL_ROWS);
    expect(result.capped).toBe(true);
  });
});

describe('actionIdFor', () => {
  it('is the same for the same action whatever the key order', () => {
    expect(actionIdFor({ type: 'play', card: 'R7', uno: true })).toBe(
      actionIdFor({ uno: true, card: 'R7', type: 'play' })
    );
  });

  it('differs between different actions and is short', () => {
    const first = actionIdFor({ type: 'play', card: 'R7' });

    expect(first).not.toBe(actionIdFor({ type: 'play', card: 'R8' }));
    expect(first).toHaveLength(10);
  });
});
