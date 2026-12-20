import Link from 'next/link';

export default function LandingHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/90 backdrop-blur dark:border-gray-800 dark:bg-gray-950/90">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
          <span aria-hidden="true">♠</span>
          <span>Playing Cards</span>
        </Link>
        <nav aria-label="Account" className="flex items-center gap-4 text-sm font-medium">
          <Link href="/rules" className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white">
            Rules
          </Link>
          <Link
            href="/?tab=login"
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-white transition-colors hover:bg-blue-700"
          >
            Log in
          </Link>
        </nav>
      </div>
    </header>
  );
}
