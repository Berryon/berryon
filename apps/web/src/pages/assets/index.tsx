import { AssetLibraryView } from "@/components/assets/asset-library-view";
import { useAssetStore } from "@/stores/use-asset-store";
import { useEffect } from "react";

export function AssetsPage() {
  useEffect(() => {
    return () => {
      useAssetStore.getState().exitSelectionMode();
    };
  }, []);

  return (
    <div className="mx-auto flex h-[calc(100vh-120px)] min-h-[640px] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/40 shadow-sm">
      <AssetLibraryView presentation="page" mode="manage" />
    </div>
  );
}
