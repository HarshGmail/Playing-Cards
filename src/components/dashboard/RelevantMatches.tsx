'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { ChevronLeft, ChevronRight, Radio } from 'lucide-react';
import { useFriendsMatchesQuery, useLiveMatchesQuery } from '@/lib/queries/matches';
import FriendMatchCard from './FriendMatchCard';
import LiveMatchCard from './LiveMatchCard';

const CAROUSEL_GAP_PX = 12;
const EDGE_TOLERANCE_PX = 1;

function useCarouselEdges(rowRef: RefObject<HTMLDivElement>, itemCount: number) {
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const measure = () => {
      const maxScrollLeft = row.scrollWidth - row.clientWidth;
      setAtStart(row.scrollLeft <= EDGE_TOLERANCE_PX);
      setAtEnd(row.scrollLeft >= maxScrollLeft - EDGE_TOLERANCE_PX);
    };

    measure();
    row.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(row);

    return () => {
      row.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [rowRef, itemCount]);

  return { atStart, atEnd };
}

function scrollCarouselByCard(row: HTMLDivElement | null, direction: 1 | -1) {
  if (!row) return;
  const firstCard = row.firstElementChild;
  const cardStep = firstCard instanceof HTMLElement ? firstCard.offsetWidth + CAROUSEL_GAP_PX : row.clientWidth;
  row.scrollBy({ left: direction * cardStep, behavior: 'smooth' });
}

function CarouselArrow({ direction, onClick }: { direction: 'left' | 'right'; onClick: () => void }) {
  const Icon = direction === 'left' ? ChevronLeft : ChevronRight;
  const sideClass = direction === 'left' ? 'left-2' : 'right-2';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === 'left' ? 'Scroll matches left' : 'Scroll matches right'}
      className={`absolute top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-md transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 sm:flex ${sideClass}`}
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );
}

export default function RelevantMatches({ currentUserId }: { currentUserId?: string }) {
  const { data: myLiveMatches = [] } = useLiveMatchesQuery();
  const { data: friendMatches = [] } = useFriendsMatchesQuery();
  const rowRef = useRef<HTMLDivElement>(null);
  const itemCount = myLiveMatches.length + friendMatches.length;
  const { atStart, atEnd } = useCarouselEdges(rowRef, itemCount);
  const liveCount = myLiveMatches.length + friendMatches.filter((match) => match.status === 'active').length;
  if (myLiveMatches.length === 0 && friendMatches.length === 0) return null;

  return (
    <section aria-labelledby="relevant-matches-heading">
      <h2
        id="relevant-matches-heading"
        className="mb-3 flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-white"
      >
        Relevant matches
        {liveCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold tabular-nums text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Radio className="h-3.5 w-3.5" aria-hidden />
            {liveCount} live
          </span>
        )}
      </h2>
      <div className="relative -mx-4 sm:mx-0">
        <div
          ref={rowRef}
          className="scrollbar-none flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:px-0"
        >
          {myLiveMatches.map((match) => (
            <LiveMatchCard key={match.id} match={match} currentUserId={currentUserId} />
          ))}
          {friendMatches.map((match) => (
            <FriendMatchCard key={match.id} match={match} />
          ))}
        </div>
        {!atStart && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-white to-transparent dark:from-gray-950"
          />
        )}
        {!atEnd && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-white to-transparent dark:from-gray-950"
          />
        )}
        {!atStart && <CarouselArrow direction="left" onClick={() => scrollCarouselByCard(rowRef.current, -1)} />}
        {!atEnd && <CarouselArrow direction="right" onClick={() => scrollCarouselByCard(rowRef.current, 1)} />}
      </div>
    </section>
  );
}
