import { useAssetList } from "@/hooks/use-assets";
import { useAssetStore } from "@/stores/use-asset-store";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { AssetCard } from "./asset-card";

export function AssetGrid() {
  const { t } = useTranslation("assets");

  // Subscribe to only the fields used for the query — useShallow prevents re-renders
  // when other store fields change
  const { selectedFolder, typeFilter, search, showTrash } = useAssetStore(
    useShallow((s) => ({
      selectedFolder: s.selectedFolder,
      typeFilter: s.typeFilter,
      search: s.search,
      showTrash: s.showTrash,
    })),
  );

  const { data, isLoading } = useAssetList({
    folderId: selectedFolder,
    type: typeFilter,
    search,
    trash: showTrash,
  });

  const items = data?.items ?? [];

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        {showTrash ? t("dialog.emptyTrash") : t("dialog.emptyState")}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
      {items.map((asset) => (
        <AssetCard key={asset.id} asset={asset} />
      ))}
    </div>
  );
}
