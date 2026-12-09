import { z } from 'zod';
import { UNO_ALL_COLOURS, isUnoCardCode } from './cards';

const colourSchema = z.enum(UNO_ALL_COLOURS);

const cardCodeSchema = z.string().refine(isUnoCardCode, 'Unknown card');

export const unoActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    card: cardCodeSchema,
    colour: colourSchema.optional(),
    uno: z.boolean().optional(),
  }),
  z.object({ type: z.literal('draw') }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('challenge') }),
  z.object({ type: z.literal('catch') }),
  z.object({ type: z.literal('choose-colour'), colour: colourSchema }),
]);
