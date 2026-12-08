import { create } from "zustand";

export const RIGHT_DRAWER_WIDTH = 280;
export const LEFT_RESOURCE_DRAWER_WIDTH = 320;

export type CanvasRailPanel = "add" | "tasks" | "shapes" | "layers";
export type RightDrawerPanel = "layers" | "files" | "comments";
export type LeftResourcePanel = "reference" | "assets";
export type CommentMarkMode = "pin" | "lasso" | "box";

interface CanvasRailState {
  requestedPanel: CanvasRailPanel | null;
  requestPanel: (panel: CanvasRailPanel) => void;
  clearRequest: () => void;
  rightDrawer: RightDrawerPanel | null;
  setRightDrawer: (panel: RightDrawerPanel | null) => void;
  toggleRightDrawer: (panel: RightDrawerPanel) => void;
  leftDrawer: LeftResourcePanel | null;
  setLeftDrawer: (panel: LeftResourcePanel | null) => void;
  toggleLeftDrawer: (panel: LeftResourcePanel) => void;
  commentToolActive: boolean;
  commentMarkMode: CommentMarkMode;
  setCommentToolActive: (active: boolean) => void;
  setCommentMarkMode: (mode: CommentMarkMode) => void;
  shortcutsModalOpen: boolean;
  setShortcutsModalOpen: (open: boolean) => void;
  toggleShortcutsModal: () => void;
}

export const useCanvasRailStore = create<CanvasRailState>()((set) => ({
  requestedPanel: null,
  requestPanel: (requestedPanel) => {
    if (requestedPanel === "layers") {
      set({ rightDrawer: "layers", requestedPanel: null });
      return;
    }
    if (requestedPanel === "tasks") {
      set({ rightDrawer: "files", requestedPanel: null });
      return;
    }
    set({ requestedPanel });
  },
  clearRequest: () => set({ requestedPanel: null }),
  rightDrawer: null,
  setRightDrawer: (rightDrawer) => set({ rightDrawer }),
  toggleRightDrawer: (panel) =>
    set((state) => ({ rightDrawer: state.rightDrawer === panel ? null : panel })),
  leftDrawer: null,
  setLeftDrawer: (leftDrawer) => set({ leftDrawer }),
  toggleLeftDrawer: (panel) =>
    set((state) => ({ leftDrawer: state.leftDrawer === panel ? null : panel })),
  commentToolActive: false,
  commentMarkMode: "pin",
  setCommentToolActive: (commentToolActive) => set({ commentToolActive }),
  setCommentMarkMode: (commentMarkMode) => set({ commentMarkMode }),
  shortcutsModalOpen: false,
  setShortcutsModalOpen: (shortcutsModalOpen) => set({ shortcutsModalOpen }),
  toggleShortcutsModal: () => set((state) => ({ shortcutsModalOpen: !state.shortcutsModalOpen })),
}));

export function openGenerationTasksPanel() {
  useCanvasRailStore.getState().setRightDrawer("files");
}
