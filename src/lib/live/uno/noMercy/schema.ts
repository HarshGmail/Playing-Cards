import { z } from 'zod';
import { UNO_COLOURS, isUnoCardCode } from '../core/cards';

const colourSchema = z.enum(UNO_COLOURS);

const cardCodeSchema = z.string().refine(isUnoCardCode, 'Unknown card');

export const noMercyActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    card: cardCodeSchema,
    colour: colourSchema.optional(),
    uno: z.boolean().optional(),
    target: z.string().min(1).optional(),
  }),
  z.object({ type: z.literal('draw') }),
  z.object({ type: z.literal('catch') }),
  z.object({ type: z.literal('name-colour'), colour: colourSchema }),
]);
