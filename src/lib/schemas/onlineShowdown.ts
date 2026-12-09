import { z } from 'zod';

const CARD_CODE_PATTERN = /^(?:[A2-9TJQK][SHCD]|X[12])\.\d{1,2}$/;
export const MAX_CARDS_PUT_DOWN = 3;

export const cardCodeSchema = z.string().regex(CARD_CODE_PATTERN, 'Unknown card');
const versionSchema = z.number().int().min(0);
const stepIdSchema = z.string().trim().min(1).max(64);

export const onlineActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('deal'), version: versionSchema }),
  z.object({ action: z.literal('cancel'), version: versionSchema }),
  z.object({ action: z.literal('show'), version: versionSchema }),
  z.object({
    action: z.literal('put-down'),
    version: versionSchema,
    discard: z.array(cardCodeSchema).min(1).max(MAX_CARDS_PUT_DOWN),
    pick: z.enum(['open', 'closed']).nullable(),
  }),
  z.object({ action: z.literal('start-demo'), version: versionSchema }),
  z.object({ action: z.literal('skip-demo'), version: versionSchema }),
  z.object({ action: z.literal('end-demo'), version: versionSchema }),
  z.object({
    action: z.literal('dismiss-coach'),
    version: versionSchema,
    stepId: stepIdSchema,
  }),
]);

export const onlinePollQuerySchema = z.object({
  v: z.coerce.number().int().min(0).optional(),
  wait: z
    .enum(['0', '1'])
    .optional()
    .transform((value) => value === '1'),
});

export type OnlineActionInput = z.infer<typeof onlineActionSchema>;
