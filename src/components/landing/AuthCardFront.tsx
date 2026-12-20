import type { AuthTab } from '@/lib/landing/authEntry';

interface AuthCardFrontProps {
  onChoose: (tab: AuthTab) => void;
}

interface AuthChoice {
  tab: AuthTab;
  label: string;
  toneClasses: string;
}

const CHOICES: AuthChoice[] = [
  { tab: 'login', label: 'Log in', toneClasses: 'bg-blue-600 shadow-blue-600/25 hover:bg-blue-700' },
  { tab: 'signup', label: 'Create account', toneClasses: 'bg-violet-600 shadow-violet-600/25 hover:bg-violet-700' },
];

const CHOICE_BUTTON_CLASSES =
  'flex min-h-[3.25rem] w-full items-center justify-center rounded-xl px-4 py-3.5 text-base font-semibold text-white shadow-md transition-colors';

const CORNER_INDEX_CLASSES =
  'pointer-events-none absolute flex flex-col items-center gap-0.5 leading-none text-gray-900 dark:text-white';

function CornerIndex({ placement }: { placement: string }) {
  return (
    <div aria-hidden="true" className={`${CORNER_INDEX_CLASSES} ${placement}`}>
      <span className="text-xl font-bold">A</span>
      <span className="text-base">♠</span>
    </div>
  );
}

export default function AuthCardFront({ onChoose }: AuthCardFrontProps) {
  return (
    <div className="relative flex h-full flex-col rounded-2xl bg-white p-3 dark:bg-gray-900">
      <div className="relative flex flex-1 flex-col items-center justify-center rounded-xl border-2 border-gray-200 px-8 dark:border-gray-700">
        <CornerIndex placement="left-4 top-4" />
        <CornerIndex placement="bottom-4 right-4 rotate-180" />

        <span aria-hidden="true" className="text-8xl leading-none text-gray-900 dark:text-white">
          ♠
        </span>
        <h2 className="mt-6 text-center text-xl font-bold text-gray-900 dark:text-white">Welcome to the table</h2>
        <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
          Log in or create an account to start keeping score.
        </p>

        <div className="mt-8 flex w-full flex-col gap-3">
          {CHOICES.map((choice) => (
            <button
              key={choice.tab}
              type="button"
              onClick={() => onChoose(choice.tab)}
              className={`${CHOICE_BUTTON_CLASSES} ${choice.toneClasses}`}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
