import Link from 'next/link';
import { landingFormats } from '@/lib/games/landingFormats';

const RANKING_LINKS = [
  { href: '/rules/rating', label: 'How rating works' },
  { href: '/rules/win-chances', label: 'How win chances work' },
];

export default function LandingFooter() {
  const ruleLinks = landingFormats().flatMap((format) =>
    format.rulesPath ? [{ href: format.rulesPath, label: format.label }] : []
  );
  const linkClasses = 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white';

  return (
    <footer className="border-t border-gray-200 dark:border-gray-800">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-3 sm:px-6">
        <nav aria-label="Game rules">
          <p className="font-semibold text-gray-900 dark:text-white">Game rules</p>
          <ul className="mt-3 space-y-2">
            <li>
              <Link href="/rules" className={linkClasses}>
                All rules
              </Link>
            </li>
            {ruleLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClasses}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Rankings">
          <p className="font-semibold text-gray-900 dark:text-white">Rankings</p>
          <ul className="mt-3 space-y-2">
            {RANKING_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClasses}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Account">
          <p className="font-semibold text-gray-900 dark:text-white">Account</p>
          <ul className="mt-3 space-y-2">
            <li>
              <Link href="/?tab=login" className={linkClasses}>
                Log in
              </Link>
            </li>
            <li>
              <Link href="/?tab=signup" className={linkClasses}>
                Create account
              </Link>
            </li>
            <li>
              <Link href="/forgot-password" className={linkClasses}>
                Forgot password
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
