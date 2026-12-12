import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { SubmitFeedbackInput } from '@/lib/schemas/feedback';

export function useSubmitFeedbackMutation() {
  return useMutation({
    mutationFn: (input: SubmitFeedbackInput) =>
      apiFetch<{ ok: true }>('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
  });
}
