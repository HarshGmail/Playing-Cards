import { create } from 'zustand';

interface RealtimeConnectionState {
  connected: boolean;
  setConnected: (connected: boolean) => void;
}

export const useRealtimeConnectionStore = create<RealtimeConnectionState>((set) => ({
  connected: false,
  setConnected: (connected) => set({ connected }),
}));

export function useRealtimeConnected(): boolean {
  return useRealtimeConnectionStore((state) => state.connected);
}
