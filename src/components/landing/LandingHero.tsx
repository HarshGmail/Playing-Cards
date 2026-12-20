import Link from 'next/link';
import LandingAuthCard from './LandingAuthCard';
import type { CardFace } from '@/lib/landing/authEntry';

interface LandingHeroProps {
  destination: string;
  initialFace: CardFace;
}

export default function LandingHero({ destination, initialFace }: LandingHeroProps) {
  return (
    <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-12 pt-10 sm:px-6 lg:grid-cols-2 lg:items-center lg:gap-16 lg:pb-20 lg:pt-20">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400">
          Score tracker and live play
        </p>
        <h1 className="mt-3 text-4xl font-bold text-gray-900 dark:text-white sm:text-5xl">
          ♠ Playing Cards
        </h1>
        <p className="mt-4 text-lg text-gray-600 dark:text-gray-400">
          Keep score for your card nights, or sit down at a live table with friends and play it out online.
        </p>
        <Link
          href="/rules"
          className="mt-6 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          Browse the game rules
        </Link>
      </div>

      <div className="w-full max-w-md lg:justify-self-end">
        <LandingAuthCard key={initialFace} destination={destination} initialFace={initialFace} />
      </div>
    </section>
  );
}
