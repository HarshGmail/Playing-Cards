import { create } from 'zustand';

interface SpotlightState {
  roundMomentActive: boolean;
  setRoundMomentActive: (active: boolean) => void;
}

export const useSpotlightStore = create<SpotlightState>((set) => ({
  roundMomentActive: false,
  setRoundMomentActive: (active) => set({ roundMomentActive: active }),
}));
