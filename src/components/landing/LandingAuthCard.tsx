'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import LoginForm from '@/components/auth/LoginForm';
import SignupForm from '@/components/auth/SignupForm';
import type { AuthTab } from '@/lib/landing/authEntry';

interface LandingAuthCardProps {
  destination: string;
  initialTab: AuthTab;
}

const TABS: { value: AuthTab; label: string }[] = [
  { value: 'signup', label: 'Create account' },
  { value: 'login', label: 'Log in' },
];

const TAB_BASE_CLASSES = 'flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors';
const TAB_ACTIVE_CLASSES = 'bg-white text-gray-900 shadow dark:bg-gray-700 dark:text-white';
const TAB_IDLE_CLASSES = 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200';

export default function LandingAuthCard({ destination, initialTab }: LandingAuthCardProps) {
  const router = useRouter();
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const panelId = useId();

  const goToDestination = () => router.push(destination);

  return (
    <section
      id="get-started"
      aria-label="Account"
      className="w-full rounded-2xl bg-gray-50 p-5 shadow-lg dark:bg-gray-900 sm:p-8"
    >
      <div role="tablist" aria-label="Account options" className="mb-6 flex gap-1 rounded-lg bg-gray-200 p-1 dark:bg-gray-800">
        {TABS.map((option) => {
          const isActive = tab === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              id={`${panelId}-${option.value}-tab`}
              aria-selected={isActive}
              aria-controls={`${panelId}-panel`}
              onClick={() => setTab(option.value)}
              className={`${TAB_BASE_CLASSES} ${isActive ? TAB_ACTIVE_CLASSES : TAB_IDLE_CLASSES}`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`${panelId}-panel`} aria-labelledby={`${panelId}-${tab}-tab`}>
        {tab === 'signup' ? (
          <SignupForm onSuccess={goToDestination} />
        ) : (
          <LoginForm onSuccess={goToDestination} />
        )}
      </div>
    </section>
  );
}
