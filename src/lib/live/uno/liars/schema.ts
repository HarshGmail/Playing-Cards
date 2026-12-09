import { z } from 'zod';
import { UNO_COLOURS } from '../core/cards';
import { allClaimableCodes, isLiarsDeckCode } from './cards';

const colourSchema = z.enum(UNO_COLOURS);

const cardCodeSchema = z.string().refine(isLiarsDeckCode, 'Unknown card');

const claimCodeSchema = z.string().refine((code) => allClaimableCodes().includes(code), 'Unknown claim');

const playerIdSchema = z.string().min(1).max(64);

export const liarsActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    card: cardCodeSchema,
    colour: colourSchema.optional(),
    uno: z.boolean().optional(),
    faceDown: z.boolean().optional(),
    claim: claimCodeSchema.optional(),
    swapWith: playerIdSchema.optional(),
  }),
  z.object({ type: z.literal('draw') }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('challenge') }),
  z.object({ type: z.literal('catch') }),
  z.object({ type: z.literal('accept') }),
  z.object({ type: z.literal('answer-wild-challenge'), card: cardCodeSchema }),
  z.object({ type: z.literal('reveal-wild-challenge'), target: playerIdSchema }),
]);
