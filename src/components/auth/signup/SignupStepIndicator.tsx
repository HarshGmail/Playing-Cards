'use client';

interface SignupStepIndicatorProps {
  current: number;
  total: number;
}

const STEP_BAR_CLASSES = 'h-1.5 w-6 rounded-full';
const ACTIVE_STEP_CLASSES = 'bg-violet-600';
const IDLE_STEP_CLASSES = 'bg-gray-300 dark:bg-gray-700';

export default function SignupStepIndicator({ current, total }: SignupStepIndicatorProps) {
  const steps = Array.from({ length: total }, (_, index) => index + 1);

  return (
    <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400">
      <span aria-live="polite">
        Step {current} of {total}
      </span>
      <div className="flex gap-1.5" aria-hidden="true">
        {steps.map((step) => (
          <span key={step} className={`${STEP_BAR_CLASSES} ${step <= current ? ACTIVE_STEP_CLASSES : IDLE_STEP_CLASSES}`} />
        ))}
      </div>
    </div>
  );
}
