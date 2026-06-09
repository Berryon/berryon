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
    <section className="flex h-[calc(100vh-104px)] min-h-[640px] w-full flex-col overflow-hidden">
      <AssetLibraryView presentation="page" mode="manage" />
    </section>
  );
}
