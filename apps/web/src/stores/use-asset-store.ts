import type { AssetType } from "@repo/shared";
import { create } from "zustand";

interface AssetDialogState {
  open: boolean;
  selectedFolder: string | null;
  typeFilter: AssetType | null;
  search: string;
  selectedAssetIds: Set<string>;
  showTrash: boolean;
  selectionMode: boolean;

  openDialog: () => void;
  closeDialog: () => void;
  setSelectedFolder: (folderId: string | null) => void;
  setTypeFilter: (type: AssetType | null) => void;
  setSearch: (search: string) => void;
  toggleAssetSelection: (assetId: string) => void;
  setAssetSelection: (assetId: string) => void;
  clearSelection: () => void;
  setShowTrash: (show: boolean) => void;
  enterSelectionMode: () => void;
  exitSelectionMode: () => void;
}

export const useAssetStore = create<AssetDialogState>((set) => ({
  open: false,
  selectedFolder: null,
  typeFilter: null,
  search: "",
  selectedAssetIds: new Set(),
  showTrash: false,
  selectionMode: false,

  openDialog: () => set({ open: true }),
  closeDialog: () =>
    set({
      open: false,
      selectedAssetIds: new Set(),
      search: "",
      showTrash: false,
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
  setShowTrash: (show) => set({ showTrash: show, selectedAssetIds: new Set() }),
  enterSelectionMode: () => set({ selectionMode: true }),
  exitSelectionMode: () => set({ selectionMode: false, selectedAssetIds: new Set() }),
}));
