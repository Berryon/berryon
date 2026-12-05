import { create } from "zustand";

interface MoodboardStore {
  activeByProject: Record<string, string | null>;
  setActiveMoodboard: (projectId: string, moodboardId: string) => void;
  clearActiveMoodboard: (projectId: string) => void;
  getActiveMoodboardId: (projectId: string | null | undefined) => string | null;
}

export const useMoodboardStore = create<MoodboardStore>()((set, get) => ({
  activeByProject: {},

  setActiveMoodboard: (projectId, moodboardId) => {
    set((state) => {
      if (state.activeByProject[projectId] === moodboardId) return state;
      return {
        activeByProject: {
          ...state.activeByProject,
          [projectId]: moodboardId,
        },
      };
    });
  },

  clearActiveMoodboard: (projectId) => {
    set((state) => {
      if (!(projectId in state.activeByProject)) return state;
      const next = { ...state.activeByProject };
      delete next[projectId];
      return { activeByProject: next };
    });
  },

  getActiveMoodboardId: (projectId) => {
    if (!projectId) return null;
    return get().activeByProject[projectId] ?? null;
  },
}));
