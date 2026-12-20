export const REALTIME_POLL_INTERVAL_MS = 60_000;
export const KEEPALIVE_INTERVAL_MS = 25_000;
export const HIDDEN_DISCONNECT_MS = 5 * 60_000;
export const RECONNECT_BASE_MS = 1_000;
export const RECONNECT_MAX_MS = 30_000;

export function reconnectDelayMs(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** attempt);
  return Math.round(ceiling * (0.5 + random() / 2));
}

export function refetchIntervalWhileConnected(connected: boolean, disconnectedMs: number): number {
  return connected ? REALTIME_POLL_INTERVAL_MS : disconnectedMs;
}
