import type { AssetType } from "@repo/shared";
import { create } from "zustand";

export type AssetDialogMode = "canvas" | "manage";

interface AssetDialogState {
  open: boolean;
  mode: AssetDialogMode;
  selectedFolder: string | null;
  typeFilter: AssetType | null;
  search: string;
  selectedAssetIds: Set<string>;
  selectionMode: boolean;

  openDialog: (mode?: AssetDialogMode) => void;
  closeDialog: () => void;
  setSelectedFolder: (folderId: string | null) => void;
  setTypeFilter: (type: AssetType | null) => void;
  setSearch: (search: string) => void;
  toggleAssetSelection: (assetId: string) => void;
  setAssetSelection: (assetId: string) => void;
  clearSelection: () => void;
  enterSelectionMode: () => void;
  exitSelectionMode: () => void;
}

export const useAssetStore = create<AssetDialogState>((set) => ({
  open: false,
  mode: "canvas",
  selectedFolder: null,
  typeFilter: null,
  search: "",
  selectedAssetIds: new Set(),
  selectionMode: false,

  openDialog: (mode = "canvas") => set({ open: true, mode }),
  closeDialog: () =>
    set({
      open: false,
      selectedAssetIds: new Set(),
      search: "",
      selectionMode: false,
    }),
  setSelectedFolder: (folderId) => set({ selectedFolder: folderId, selectedAssetIds: new Set() }),
  setTypeFilter: (type) => set({ typeFilter: type, selectedAssetIds: new Set() }),
  setSearch: (search) => set({ search }),
  toggleAssetSelection: (assetId) =>
    set((state) => {
      const next = new Set(state.selectedAssetIds);
      if (next.has(assetId)) {
        next.delete(assetId);
      } else {
        next.add(assetId);
      }
      return { selectedAssetIds: next };
    }),
  setAssetSelection: (assetId) => set({ selectedAssetIds: new Set([assetId]) }),
  clearSelection: () => set({ selectedAssetIds: new Set() }),
  enterSelectionMode: () => set({ selectionMode: true }),
  exitSelectionMode: () => set({ selectionMode: false, selectedAssetIds: new Set() }),
}));
