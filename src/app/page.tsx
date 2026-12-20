import { redirect } from 'next/navigation';
import LandingHeader from '@/components/landing/LandingHeader';
import LandingHero from '@/components/landing/LandingHero';
import FormatsSection from '@/components/landing/FormatsSection';
import CommunityStatsSection from '@/components/landing/CommunityStatsSection';
import LivePlaySection from '@/components/landing/LivePlaySection';
import MilestonesSection from '@/components/landing/MilestonesSection';
import TableModesSection from '@/components/landing/TableModesSection';
import PublicLeaderboardPanel from '@/components/landing/PublicLeaderboardPanel';
import LandingFooter from '@/components/landing/LandingFooter';
import { signedInUserId } from '@/lib/auth/session';
import { initialCardFace, safeRedirect } from '@/lib/landing/authEntry';
import { DEFAULT_PUBLIC_LEADERBOARD_GAME } from '@/lib/games/publicLeaderboardFormats';
import { loadCachedPublicLeaderboard } from '@/lib/stats/publicLeaderboard';

interface LandingPageProps {
  searchParams: { redirect?: string; tab?: string };
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const destination = safeRedirect(searchParams.redirect);
  if (await signedInUserId()) redirect(destination);

  const initialFace = initialCardFace(searchParams.tab);
  const leaderboardRows = await loadCachedPublicLeaderboard(DEFAULT_PUBLIC_LEADERBOARD_GAME);

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-white">
      <LandingHeader />
      <main>
        <LandingHero destination={destination} initialFace={initialFace} />
        <FormatsSection />
        <CommunityStatsSection />
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-16">
          <LivePlaySection />
          <PublicLeaderboardPanel initialRows={leaderboardRows} />
        </div>
        <MilestonesSection />
        <TableModesSection />
      </main>
      <LandingFooter />
    </div>
  );
}
