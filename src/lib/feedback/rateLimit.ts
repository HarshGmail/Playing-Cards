export const FEEDBACK_LIMIT_PER_DAY = 5;
export const FEEDBACK_WINDOW_MS = 24 * 60 * 60 * 1000;

export function canSubmitFeedback(recentCount: number): boolean {
  return recentCount < FEEDBACK_LIMIT_PER_DAY;
}
