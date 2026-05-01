import { useAssetList } from "@/hooks/use-assets";
import { useAssetStore } from "@/stores/use-asset-store";
import { UploadSimple } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { AssetCard } from "./asset-card";
import type { AddAssetToCanvasHandler, UsePromptAssetHandler } from "./types";

interface AssetGridProps {
  /** Callback to trigger the file picker for upload */
  onUploadClick?: () => void;
  onAddAssetToCanvas?: AddAssetToCanvasHandler;
  onUsePrompt?: UsePromptAssetHandler;
  enabled?: boolean;
}

export function AssetGrid({
  onUploadClick,
  onAddAssetToCanvas,
  onUsePrompt,
  enabled = true,
}: AssetGridProps) {
  const { t } = useTranslation("assets");

  // Subscribe to only the fields used for the query — useShallow prevents re-renders
  // when other store fields change
  const { selectedFolder, typeFilter, search } = useAssetStore(
    useShallow((s) => ({
      selectedFolder: s.selectedFolder,
      typeFilter: s.typeFilter,
      search: s.search,
    })),
  );

  const { data, isLoading } = useAssetList({
    folderId: selectedFolder,
    type: typeFilter,
    search,
    enabled,
  });

  const items = data?.items ?? [];
  const hasSearchOrFilter = !!search || typeFilter !== null;

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading...
      </div>
    );
  }

  // Truly empty (no search/filter applied) — show dropzone
  if (items.length === 0 && !hasSearchOrFilter) {
    return (
      <div className="flex h-full min-h-[200px] items-center justify-center p-4">
        <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border-2 border-dashed border-border py-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <UploadSimple className="h-6 w-6 text-muted-foreground" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">{t("empty.dropTitle")}</p>
            <p className="mt-1 max-w-[240px] text-xs text-muted-foreground">
              {t("empty.dropDesc")}
            </p>
          </div>
          <button
            type="button"
            className="rounded-md border border-border bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
            onClick={onUploadClick}
          >
            {t("empty.orClickToUpload")}
          </button>
        </div>
      </div>
    );
  }

  // Search/filter returned no results
  if (items.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        {t("empty.noMatches")}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
      {items.map((asset) => (
        <AssetCard
          key={asset.id}
          asset={asset}
          onAddAssetToCanvas={onAddAssetToCanvas}
          onUsePrompt={onUsePrompt}
        />
      ))}
    </div>
  );
}
