export const MAX_CANDIDATE_ACTIONS = 200;

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .filter((key) => record[key] !== undefined)
        .map((key) => [key, canonicalValue(record[key])])
    );
  }
  return value;
}

export function actionKeyOf(action: unknown): string {
  return JSON.stringify(canonicalValue(action));
}

export function uniqueCandidates<TAction>(actions: readonly TAction[]): TAction[] {
  const byKey = new Map<string, TAction>();
  for (const action of actions) {
    const key = actionKeyOf(action);
    if (!byKey.has(key)) byKey.set(key, action);
  }
  return Array.from(byKey.values()).slice(0, MAX_CANDIDATE_ACTIONS);
}

export function* combinationsOf<T>(items: readonly T[], size: number, start = 0): Generator<T[]> {
  if (size === 0) {
    yield [];
    return;
  }
  for (let index = start; index <= items.length - size; index += 1) {
    for (const rest of combinationsOf(items, size - 1, index + 1)) {
      yield [items[index], ...rest];
    }
  }
}
