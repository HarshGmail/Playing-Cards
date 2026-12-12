const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function definedEntries<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined)
  ) as Partial<T>;
}

export function exclusiveUntil(value: string): Date {
  const parsed = new Date(value);
  return DATE_ONLY_PATTERN.test(value) ? new Date(parsed.getTime() + ONE_DAY_MS) : parsed;
}
