'use client';

import { useId, useState, type FormEvent } from 'react';
import SegmentedToggle from '@/components/profile/SegmentedToggle';
import { useSubmitFeedbackMutation } from '@/lib/queries/feedback';
import {
  FEEDBACK_MESSAGE_MAX_LENGTH,
  type SubmitFeedbackInput,
} from '@/lib/schemas/feedback';

type FeedbackCategory = SubmitFeedbackInput['category'];

const CATEGORY_OPTIONS: Array<{ value: FeedbackCategory; label: string }> = [
  { value: 'bug', label: 'Bug' },
  { value: 'idea', label: 'Idea' },
  { value: 'other', label: 'Other' },
];

const FALLBACK_ERROR_MESSAGE = 'Could not send your feedback. Please try again.';

export default function FeedbackSettings() {
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [message, setMessage] = useState('');
  const messageId = useId();
  const submitFeedback = useSubmitFeedbackMutation();

  const trimmedMessage = message.trim();
  const canSend = trimmedMessage.length > 0 && !submitFeedback.isPending;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    submitFeedback.mutate(
      { category, message: trimmedMessage, page: window.location.pathname },
      { onSuccess: () => setMessage('') }
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <SegmentedToggle
        options={CATEGORY_OPTIONS}
        value={category}
        onChange={setCategory}
        ariaLabel="Feedback category"
      />

      <div className="space-y-1">
        <label htmlFor={messageId} className="sr-only">
          Your feedback
        </label>
        <textarea
          id={messageId}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={FEEDBACK_MESSAGE_MAX_LENGTH}
          rows={4}
          placeholder="What is broken, or what would you like to see?"
          className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p className="text-right text-xs text-gray-500 dark:text-gray-400">
          {message.length} / {FEEDBACK_MESSAGE_MAX_LENGTH}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!canSend}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {submitFeedback.isPending ? 'Sending...' : 'Send'}
        </button>
        {submitFeedback.isSuccess && (
          <p role="status" className="text-sm text-green-700 dark:text-green-400">
            Thanks, we read every message.
          </p>
        )}
        {submitFeedback.isError && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {submitFeedback.error.message || FALLBACK_ERROR_MESSAGE}
          </p>
        )}
      </div>
    </form>
  );
}
