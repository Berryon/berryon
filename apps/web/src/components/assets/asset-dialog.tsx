import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useInsertToCanvas } from "@/hooks/use-assets";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import type { AssetType } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { AssetFoldersSidebar } from "./asset-folders-sidebar";
import { AssetGrid } from "./asset-grid";
import { AssetUpload } from "./asset-upload";
import { StorageBar } from "./storage-bar";

export function AssetDialog() {
  const { t } = useTranslation("assets");
  const params = useParams<{ projectId: string }>();
  const insertToCanvas = useInsertToCanvas();

  // Subscribe to individual fields
  const open = useAssetStore((s) => s.open);
  const closeDialog = useAssetStore((s) => s.closeDialog);
  const typeFilter = useAssetStore((s) => s.typeFilter);
  const setTypeFilter = useAssetStore((s) => s.setTypeFilter);
  const selectedAssetIds = useAssetStore((s) => s.selectedAssetIds);
  const showTrash = useAssetStore((s) => s.showTrash);
  const setSearch = useAssetStore((s) => s.setSearch);

  // Debounced search: local state + timer
  const [searchInput, setSearchInput] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearch(value), 300);
  };

  // Clear debounce timer on unmount
  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  const handleInsert = async () => {
    if (!params.projectId || selectedAssetIds.size === 0) return;
    await insertToCanvas.mutateAsync({
      assetIds: Array.from(selectedAssetIds),
      projectId: params.projectId,
    });
    closeDialog();
  };

  const filterTabs: Array<{ key: AssetType | null; label: string }> = [
    { key: null, label: t("filters.all") },
    { key: "image", label: t("filters.images") },
    { key: "video", label: t("filters.videos") },
    { key: "prompt", label: t("filters.prompts") },
  ];

  const hasSelection = selectedAssetIds.size > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) closeDialog();
      }}
    >
      <DialogContent
        hideCloseButton
        className="flex h-[80vh] w-[80vw] max-w-none flex-col gap-0 overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">{t("dialog.title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("dialog.title")}</DialogDescription>

        <div className="flex min-h-0 flex-1">
          {/* Left sidebar */}
          <div className="w-44 shrink-0 border-r border-border/70 bg-muted/30 p-3">
            <AssetFoldersSidebar />
          </div>

          {/* Main content */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Top bar */}
            <div className="flex items-center gap-3 border-b border-border/70 px-4 py-2.5">
              <input
                className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground"
                placeholder={t("dialog.search")}
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
              <div className="flex items-center rounded-lg bg-muted/55 p-0.5">
                {filterTabs.map((tab) => (
                  <button
                    key={tab.key ?? "all"}
                    type="button"
                    className={cn(
                      "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                      typeFilter === tab.key
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setTypeFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <AssetUpload />
            </div>

            {/* Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <AssetGrid />
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex items-center justify-between border-t border-border/70 px-4 py-2.5">
          <StorageBar />
          <div className="flex items-center gap-2">
            {!showTrash && hasSelection ? (
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                onClick={handleInsert}
                disabled={insertToCanvas.isPending}
              >
                {t("dialog.insertCount", { count: selectedAssetIds.size })}
              </button>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
