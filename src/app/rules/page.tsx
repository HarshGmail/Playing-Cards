import type { Metadata } from 'next';
import Link from 'next/link';
import { GAMES, GAME_TYPES, namedVariantsIn } from '@/lib/games/catalog';

export const metadata: Metadata = {
  title: 'Game Rules | Playing Cards',
  description: 'House rules for the card games this app keeps score for.',
};

const RULES_CARD_CLASS =
  'block rounded-lg border border-gray-200 dark:border-gray-800 p-4 hover:border-blue-500 dark:hover:border-blue-500 transition';

function RulesCard({ href, title, blurb }: { href: string; title: string; blurb: string }) {
  return (
    <Link href={href} className={RULES_CARD_CLASS}>
      <span className="font-semibold text-gray-900 dark:text-white">{title}</span>
      <span className="block mt-1 text-sm text-gray-600 dark:text-gray-400">{blurb}</span>
    </Link>
  );
}

export default function RulesIndexPage() {
  const documented = GAME_TYPES.map((type) => GAMES[type]).filter(
    (game) => game.rulesPath !== null
  );

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Game rules</h1>
      <p className="mt-2 text-gray-600 dark:text-gray-400">
        House rules for the games this app keeps score for. Share these links freely — no
        account needed to read them.
      </p>

      <ul className="mt-8 space-y-3">
        {documented.map((game) => (
          <li key={game.type}>
            <RulesCard href={game.rulesPath as string} title={game.label} blurb={game.blurb} />
          </li>
        ))}
        {namedVariantsIn('least-count').map((variant) => (
          <li key={variant.key}>
            <RulesCard href={variant.rulesPath} title={variant.label} blurb={variant.blurb} />
          </li>
        ))}
      </ul>

      <h2 className="mt-10 text-xl font-bold text-gray-900 dark:text-white">UNO</h2>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
        How each format plays. Scoring is up to your table: pick highest or lowest wins when you create the match.
      </p>
      <ul className="mt-3 space-y-3">
        {namedVariantsIn('uno').map((variant) => (
          <li key={variant.key}>
            <RulesCard href={variant.rulesPath} title={variant.label} blurb={variant.blurb} />
          </li>
        ))}
      </ul>

      <h2 className="mt-10 text-xl font-bold text-gray-900 dark:text-white">Rankings</h2>
      <Link
        href="/rules/rating"
        className="mt-3 block rounded-lg border border-gray-200 dark:border-gray-800 p-4 hover:border-blue-500 dark:hover:border-blue-500 transition"
      >
        <span className="font-semibold text-gray-900 dark:text-white">How rating works</span>
        <span className="block mt-1 text-sm text-gray-600 dark:text-gray-400">
          The chess-style number on your profile and the leaderboards, explained.
        </span>
      </Link>
      <Link
        href="/rules/win-chances"
        className="mt-3 block rounded-lg border border-gray-200 dark:border-gray-800 p-4 hover:border-blue-500 dark:hover:border-blue-500 transition"
      >
        <span className="font-semibold text-gray-900 dark:text-white">How win chances work</span>
        <span className="block mt-1 text-sm text-gray-600 dark:text-gray-400">
          The live percentage on a match leaderboard, and what goes into it.
        </span>
      </Link>
    </div>
  );
}
