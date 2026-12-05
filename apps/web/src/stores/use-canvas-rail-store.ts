import { create } from "zustand";

export type CanvasRailPanel = "add" | "tasks" | "shapes" | "layers";

interface CanvasRailState {
  requestedPanel: CanvasRailPanel | null;
  requestPanel: (panel: CanvasRailPanel) => void;
  clearRequest: () => void;
}

export const useCanvasRailStore = create<CanvasRailState>()((set) => ({
  requestedPanel: null,
  requestPanel: (requestedPanel) => set({ requestedPanel }),
  clearRequest: () => set({ requestedPanel: null }),
}));

export function openGenerationTasksPanel() {
  useCanvasRailStore.getState().requestPanel("tasks");
}
