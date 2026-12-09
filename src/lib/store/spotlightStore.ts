import { create } from 'zustand';

interface SpotlightState {
  roundMomentActive: boolean;
  celebrationsHeld: boolean;
  setRoundMomentActive: (active: boolean) => void;
  setCelebrationsHeld: (held: boolean) => void;
}

export const useSpotlightStore = create<SpotlightState>((set) => ({
  roundMomentActive: false,
  celebrationsHeld: false,
  setRoundMomentActive: (active) => set({ roundMomentActive: active }),
  setCelebrationsHeld: (held) => set({ celebrationsHeld: held }),
}));
