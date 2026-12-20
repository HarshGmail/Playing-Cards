import { loadViewableMatch, type ViewableMatchResult } from '@/lib/api/viewableMatch';

export function allowsSubscription(result: ViewableMatchResult): boolean {
  return result.status === 'ok';
}

export async function authorizeMatchSubscription(
  matchId: string,
  userId: string
): Promise<boolean> {
  return allowsSubscription(await loadViewableMatch(matchId, userId));
}
