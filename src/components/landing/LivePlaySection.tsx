const LIVE_PLAY_POINTS = [
  'Create a room for your match and pick a format that supports online play.',
  'Invite friends, or add the friends you already play with straight into the room.',
  'Play live with shuffled decks and turns. The table updates within a second.',
];

export default function LivePlaySection() {
  return (
    <section aria-labelledby="live-play-heading" className="space-y-5">
      <h2 id="live-play-heading" className="text-2xl font-bold text-gray-900 dark:text-white">
        Play online with friends
      </h2>
      <ul className="space-y-3">
        {LIVE_PLAY_POINTS.map((point) => (
          <li key={point} className="flex gap-3 text-gray-700 dark:text-gray-300">
            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-purple-500" />
            <span>{point}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Every round counts toward your rating, and ratings show a ± range so you can see how sure we are.
      </p>
    </section>
  );
}
