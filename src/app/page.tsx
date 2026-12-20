import { redirect } from 'next/navigation';
import LandingHeader from '@/components/landing/LandingHeader';
import LandingHero from '@/components/landing/LandingHero';
import FormatsSection from '@/components/landing/FormatsSection';
import LivePlaySection from '@/components/landing/LivePlaySection';
import PublicLeaderboardPanel from '@/components/landing/PublicLeaderboardPanel';
import LandingFooter from '@/components/landing/LandingFooter';
import { signedInUserId } from '@/lib/auth/session';
import { initialAuthTab, safeRedirect } from '@/lib/landing/authEntry';
import { loadCachedPublicLeaderboard } from '@/lib/stats/publicLeaderboard';

interface LandingPageProps {
  searchParams: { redirect?: string; tab?: string };
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const destination = safeRedirect(searchParams.redirect);
  if (await signedInUserId()) redirect(destination);

  const initialTab = initialAuthTab(searchParams.tab);
  const leaderboardRows = await loadCachedPublicLeaderboard();

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-white">
      <LandingHeader />
      <main>
        <LandingHero destination={destination} initialTab={initialTab} />
        <FormatsSection />
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-16">
          <LivePlaySection />
          <PublicLeaderboardPanel rows={leaderboardRows} />
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
