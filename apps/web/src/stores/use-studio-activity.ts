import { create } from "zustand";

interface StudioActivityState {
  activeTaskCount: number;
  setActiveTaskCount: (activeTaskCount: number) => void;
}

export const useStudioActivity = create<StudioActivityState>((set) => ({
  activeTaskCount: 0,
  setActiveTaskCount: (activeTaskCount) => set({ activeTaskCount }),
}));
