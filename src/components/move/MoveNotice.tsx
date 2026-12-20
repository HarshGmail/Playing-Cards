'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Download, X } from 'lucide-react';
import { currentMoveNotice, type MoveNotice } from '@/lib/moved/moveNotice';
import { isSnoozed, snooze } from '@/components/pwa/snooze';
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/pwa/pwaClasses';

const DISMISS_KEY = 'playing-cards-moved-banner-snoozed-until';
const DISMISS_DAYS = 1;

const BANNER_CLASS =
  'border-b border-violet-200 bg-violet-50 text-gray-900 dark:border-violet-800 dark:bg-violet-950/40 dark:text-gray-100';
const DISMISS_BUTTON_CLASS =
  'shrink-0 rounded-lg p-1.5 text-gray-500 transition hover:bg-violet-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-violet-900/40 dark:hover:text-gray-100';

export default function MoveNotice() {
  const [notice, setNotice] = useState<MoveNotice | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isTipOpen, setIsTipOpen] = useState(false);

  useEffect(() => {
    setNotice(currentMoveNotice(window.location.host));
    setIsDismissed(isSnoozed(DISMISS_KEY));
  }, []);

  if (notice?.kind !== 'banner' || isDismissed) return null;

  const dismiss = () => {
    snooze(DISMISS_KEY, DISMISS_DAYS);
    setIsDismissed(true);
  };

  const newAddress = `${notice.newOrigin}${window.location.pathname}${window.location.search}`;

  return (
    <div role="region" aria-label="Playing Cards has moved" className={BANNER_CLASS}>
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 text-sm">
        <div className="flex items-start gap-3">
          <p className="min-w-0 flex-1">
            Playing Cards has moved to <strong>{notice.newHost}</strong>. This address stops working
            on <strong>{notice.closesOnLabel}</strong>. Your account, matches and stats are all
            there; just log in again.
          </p>
          <button
            type="button"
            onClick={dismiss}
            aria-label={`Hide for ${DISMISS_DAYS} day`}
            title={`Hide for ${DISMISS_DAYS} day`}
            className={DISMISS_BUTTON_CLASS}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={newAddress} className={PRIMARY_BUTTON_CLASS}>
            Open the new site
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
          <button
            type="button"
            onClick={() => setIsTipOpen((open) => !open)}
            aria-expanded={isTipOpen}
            className={SECONDARY_BUTTON_CLASS}
          >
            <Download className="h-4 w-4" aria-hidden />
            Install it again
          </button>
        </div>
        {isTipOpen && (
          <p className="text-gray-700 dark:text-gray-300">
            Home-screen apps and notifications are set up per address. On the new site, add Playing
            Cards to your Home Screen again and turn notifications back on.
          </p>
        )}
      </div>
    </div>
  );
}
