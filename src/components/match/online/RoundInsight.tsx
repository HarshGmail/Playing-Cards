import Avatar from '@/components/common/Avatar';
import { luckLine, ROUND_INSIGHT_CAPTION, roundVerdictLine } from '@/lib/domain/roundVerdictCopy';
import type { PlayersById, ShowdownRevealInsight } from '@/types';

const UNKNOWN_PLAYER_NAME = 'Player';
const NOT_SEATED = -1;

interface RoundInsightProps {
  insight: ShowdownRevealInsight;
  seats: string[];
  playersById: PlayersById;
  viewerId: string | null;
}

export default function RoundInsight({ insight, seats, playersById, viewerId }: RoundInsightProps) {
  const nameOfSeat = (seat: number) => playersById[seats[seat]]?.name ?? UNKNOWN_PLAYER_NAME;
  const viewerIndex = viewerId === null ? NOT_SEATED : seats.indexOf(viewerId);
  const verdictText = roundVerdictLine({
    insight,
    viewerSeat: viewerIndex === NOT_SEATED ? null : viewerIndex,
    nameOfSeat,
  });

  return (
    <section
      aria-label="Odds at the deal"
      className="mx-4 mt-3 shrink-0 rounded-xl border border-gray-100 px-4 py-3 dark:border-gray-700/60"
    >
      {verdictText && (
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{verdictText}</p>
      )}
      <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-700/60">
        {seats.map((playerId, seat) => {
          const identity = playersById[playerId];
          return (
            <li key={playerId} className="flex min-w-0 items-center gap-2 py-2">
              <Avatar name={nameOfSeat(seat)} profilePicUrl={identity?.profilePicUrl} size={24} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                  {nameOfSeat(seat)}
                  {playerId === viewerId && (
                    <span className="ml-1 text-xs font-normal text-gray-500">(you)</span>
                  )}
                </p>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                  {luckLine(insight.luck[seat])}
                </p>
              </div>
              <span className="text-base font-black tabular-nums text-gray-900 dark:text-white">
                {insight.winChancePct[seat]}%
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">{ROUND_INSIGHT_CAPTION}</p>
    </section>
  );
}
