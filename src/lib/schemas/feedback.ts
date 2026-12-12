import { z } from 'zod';

export const FEEDBACK_CATEGORIES = ['bug', 'idea', 'other'] as const;
export const FEEDBACK_MESSAGE_MAX_LENGTH = 1000;
export const FEEDBACK_PAGE_MAX_LENGTH = 200;

export const submitFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES),
  message: z.string().trim().min(1).max(FEEDBACK_MESSAGE_MAX_LENGTH),
  page: z.string().trim().max(FEEDBACK_PAGE_MAX_LENGTH).startsWith('/').optional(),
});

export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;
