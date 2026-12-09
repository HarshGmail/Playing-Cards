import { z } from 'zod';

const versionSchema = z.number().int().min(0);
const stepIdSchema = z.string().trim().min(1).max(64);

export const liveActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('deal'), version: versionSchema }),
  z.object({ action: z.literal('cancel'), version: versionSchema }),
  z.object({ action: z.literal('start-demo'), version: versionSchema }),
  z.object({ action: z.literal('skip-demo'), version: versionSchema }),
  z.object({ action: z.literal('end-demo'), version: versionSchema }),
  z.object({ action: z.literal('dismiss-coach'), version: versionSchema, stepId: stepIdSchema }),
  z.object({ action: z.literal('play'), version: versionSchema, move: z.unknown() }),
]);

export type LiveActionInput = z.infer<typeof liveActionSchema>;
