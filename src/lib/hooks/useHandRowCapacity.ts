import { useEffect, useState } from 'react';
import { LAPTOP_HAND_ROW_CAPACITY, PHONE_HAND_ROW_CAPACITY } from '@/lib/cards/handRows';

const LAPTOP_MEDIA_QUERY = '(min-width: 640px)';

function matchesLaptopViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(LAPTOP_MEDIA_QUERY).matches;
}

export function useHandRowCapacity(): number {
  const [isLaptop, setIsLaptop] = useState(matchesLaptopViewport);

  useEffect(() => {
    const media = window.matchMedia(LAPTOP_MEDIA_QUERY);
    const sync = () => setIsLaptop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  return isLaptop ? LAPTOP_HAND_ROW_CAPACITY : PHONE_HAND_ROW_CAPACITY;
}
