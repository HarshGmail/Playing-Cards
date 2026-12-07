export type TableWaitOutcome = 'changed' | 'timeout';

export type Unsubscribe = () => Promise<void>;

export interface TableChangeHandlers {
  onChange: () => void;
  onFailure: (error: unknown) => void;
}

export interface WaitForTableChangeInput {
  knownVersion: number;
  readVersion: () => Promise<number>;
  subscribe: (handlers: TableChangeHandlers) => Promise<Unsubscribe>;
  timeoutMs: number;
  fallbackPollMs?: number;
}

export const TABLE_FALLBACK_POLL_MS = 250;
export const TABLE_SAFETY_RECHECK_MS = 1_000;

const noUnsubscribe: Unsubscribe = async () => {};

function ignoreTransientFailure() {}

export async function waitForTableChange({
  knownVersion,
  readVersion,
  subscribe,
  timeoutMs,
  fallbackPollMs = TABLE_FALLBACK_POLL_MS,
}: WaitForTableChangeInput): Promise<TableWaitOutcome> {
  let resolveOutcome: (outcome: TableWaitOutcome) => void = () => {};
  let rejectOutcome: (error: unknown) => void = () => {};
  const outcome = new Promise<TableWaitOutcome>((resolve, reject) => {
    resolveOutcome = resolve;
    rejectOutcome = reject;
  });

  let finished = false;
  let unsubscribe = noUnsubscribe;
  let fallbackTimer: ReturnType<typeof setInterval> | undefined;

  const checkVersion = async () => {
    const currentVersion = await readVersion();
    if (currentVersion !== knownVersion) resolveOutcome('changed');
  };

  const startPolling = (intervalMs: number) =>
    setInterval(() => {
      checkVersion().catch(ignoreTransientFailure);
    }, intervalMs);

  const startFallbackPolling = () => {
    if (finished || fallbackTimer !== undefined) return;
    fallbackTimer = startPolling(fallbackPollMs);
  };

  const timeoutTimer = setTimeout(() => resolveOutcome('timeout'), timeoutMs);

  try {
    unsubscribe = await subscribe({
      onChange: () => resolveOutcome('changed'),
      onFailure: startFallbackPolling,
    });
  } catch {
    startFallbackPolling();
  }

  const safetyRecheckTimer = startPolling(TABLE_SAFETY_RECHECK_MS);

  try {
    checkVersion().catch(rejectOutcome);
    return await outcome;
  } finally {
    finished = true;
    clearTimeout(timeoutTimer);
    clearInterval(safetyRecheckTimer);
    clearInterval(fallbackTimer);
    await unsubscribe();
  }
}
