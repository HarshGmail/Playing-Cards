import { Eye, MonitorUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface TableModeFeature {
  key: string;
  icon: LucideIcon;
  title: string;
  body: string;
}

const TABLE_MODE_FEATURES: TableModeFeature[] = [
  {
    key: 'host',
    icon: MonitorUp,
    title: 'Show the table on a big screen.',
    body: 'Host mode shows the table, standings and charts full screen for everyone in the room, while your own hand stays on your phone.',
  },
  {
    key: 'spectate',
    icon: Eye,
    title: 'Watch a live game.',
    body: 'Friends you add as spectators can watch live games. The match creator can let spectators see every hand and the next cards in the deck, and everyone at the table can see that setting.',
  },
];

function TableModeCard({ feature }: { feature: TableModeFeature }) {
  const Icon = feature.icon;
  return (
    <article className="flex gap-4 rounded-xl border border-gray-200 p-5 dark:border-gray-800">
      <span aria-hidden="true" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{feature.title}</h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">{feature.body}</p>
      </div>
    </article>
  );
}

export default function TableModesSection() {
  return (
    <section aria-label="Host and spectate modes" className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:px-6 lg:grid-cols-2">
      {TABLE_MODE_FEATURES.map((feature) => (
        <TableModeCard key={feature.key} feature={feature} />
      ))}
    </section>
  );
}
