import type { ShowdownCardCode } from '@/lib/cards/showdownCards';

const HAND_ORDER_KEY_PREFIX = 'playingcards.online-hand-order';

export function handOrderStorageKey(matchId: string, dealNumber: number): string {
  return `${HAND_ORDER_KEY_PREFIX}.${matchId}.${dealNumber}`;
}

export function readStoredHandOrder(key: string): ShowdownCardCode[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const isCodeList = Array.isArray(parsed) && parsed.every((item) => typeof item === 'string');
    return isCodeList ? parsed : null;
  } catch {
    return null;
  }
}

export function writeStoredHandOrder(key: string, order: ShowdownCardCode[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(order));
  } catch {
    return;
  }
}
