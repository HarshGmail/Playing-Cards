import { createHash } from 'node:crypto';
import { actionKeyOf } from '@/lib/live/candidates';

const ACTION_ID_LENGTH = 10;

export function actionIdFor(action: unknown): string {
  return createHash('sha256').update(actionKeyOf(action)).digest('hex').slice(0, ACTION_ID_LENGTH);
}
