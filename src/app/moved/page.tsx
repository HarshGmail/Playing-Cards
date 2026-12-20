import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';
import { currentMoveNotice } from '@/lib/moved/moveNotice';
import { PRIMARY_BUTTON_CLASS } from '@/components/pwa/pwaClasses';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Playing Cards has moved',
  description: 'Playing Cards now lives at a new address.',
};

export default function MovedPage() {
  const notice = currentMoveNotice(headers().get('host'));
  if (notice.kind !== 'closed') redirect('/');

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-10 dark:bg-gray-950">
      <div className="w-full max-w-md text-center">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Playing Cards has moved
        </h1>
        <p className="mt-4 text-gray-600 dark:text-gray-300">
          This address is closed. Playing Cards now lives at{' '}
          <strong className="text-gray-900 dark:text-white">{notice.newHost}</strong>. Your account,
          matches and stats are all there; just log in again.
        </p>
        <a href={notice.newOrigin} className={`${PRIMARY_BUTTON_CLASS} mt-8`}>
          Open the new site
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </a>
      </div>
    </main>
  );
}
