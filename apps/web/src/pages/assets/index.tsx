import { AssetLibraryView } from "@/components/assets/asset-library-view";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { useAssetStore } from "@/stores/use-asset-store";
import { useEffect } from "react";

export function AssetsPage() {
  useEffect(() => {
    return () => {
      useAssetStore.getState().exitSelectionMode();
    };
  }, []);

  return (
    <AppContentShell maxWidth="full" variant="workspace">
      <AssetLibraryView presentation="page" mode="manage" />
    </AppContentShell>
  );
}
