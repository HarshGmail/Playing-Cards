import { Trophy } from 'lucide-react';
import { MILESTONE_TRACKS, type MilestoneMetric, type MilestoneTrack } from '@/lib/domain/milestones';

const SHOWCASE_METRICS: MilestoneMetric[] = ['matchWins', 'podiumFinishes', 'peakRating', 'longestGameStreak'];
const SHOWCASE_TRACKS: MilestoneTrack[] = SHOWCASE_METRICS.flatMap((metric) =>
  MILESTONE_TRACKS.filter((track) => track.metric === metric)
);

function MilestoneBadge({ track }: { track: MilestoneTrack }) {
  const firstLevel = track.levels[0];
  return (
    <li className="flex items-center gap-4 rounded-xl border border-gray-200 p-4 dark:border-gray-800">
      <span aria-hidden="true" className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-2xl dark:bg-gray-800">
        {track.emoji}
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-gray-900 dark:text-white">{track.label}</p>
        <p className="text-sm text-gray-600 dark:text-gray-400">{track.describe(firstLevel.threshold)}</p>
      </div>
    </li>
  );
}

export default function MilestonesSection() {
  return (
    <section aria-labelledby="milestones-heading" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex items-center gap-3">
        <Trophy className="h-6 w-6 text-amber-500" aria-hidden="true" />
        <h2 id="milestones-heading" className="text-2xl font-bold text-gray-900 dark:text-white">
          Unlock milestones as you play.
        </h2>
      </div>
      <p className="mt-2 text-gray-600 dark:text-gray-400">
        Milestones are badges for what you do over time. They unlock on your profile and you can share them with friends.
      </p>
      <ul className="mt-8 grid gap-4 lg:grid-cols-2">
        {SHOWCASE_TRACKS.map((track) => (
          <MilestoneBadge key={track.metric} track={track} />
        ))}
      </ul>
    </section>
  );
}
