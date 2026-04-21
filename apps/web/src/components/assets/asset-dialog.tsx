import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAssetList, useInsertToCanvas } from "@/hooks/use-assets";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { TextAa, UploadSimple, X } from "@phosphor-icons/react";
import type { AssetType } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { AssetBulkBar } from "./asset-bulk-bar";
import { AssetFoldersSidebar } from "./asset-folders-sidebar";
import { AssetGrid } from "./asset-grid";
import { AssetUploadInput, useAssetUpload } from "./asset-upload";
import { PromptEditor } from "./prompt-editor";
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

  // For the insertable count (image/video only, not prompts) we need to query the selected items' types.
  // We pass a derived count to AssetBulkBar based on the current list data.
  const {
    selectedFolder,
    typeFilter: tf,
    search,
  } = useAssetStore(
    useShallow((s) => ({
      selectedFolder: s.selectedFolder,
      typeFilter: s.typeFilter,
      search: s.search,
    })),
  );
  const { data: listData } = useAssetList({
    folderId: selectedFolder,
    type: tf,
    search,
    trash: showTrash,
  });
  const items = listData?.items ?? [];
  const insertableCount = items.filter(
    (item) => selectedAssetIds.has(item.id) && (item.type === "image" || item.type === "video"),
  ).length;

  // Upload hook
  const { handleFiles, openFilePicker, inputRef } = useAssetUpload();

  // Prompt editor state
  const [isCreatingPrompt, setIsCreatingPrompt] = useState(false);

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

  // Reset prompt editor when dialog closes
  useEffect(() => {
    if (!open) setIsCreatingPrompt(false);
  }, [open]);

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
        {/* Hidden file input for upload */}
        <AssetUploadInput inputRef={inputRef} handleFiles={handleFiles} />

        {/* Accessible title */}
        <DialogTitle className="sr-only">{t("dialog.title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("dialog.title")}</DialogDescription>

        {/* Dialog header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <span className="text-[15px] font-semibold text-foreground">{t("dialog.title")}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              onClick={openFilePicker}
            >
              <UploadSimple className="h-4 w-4" />
              {t("dialog.upload")}
            </button>
            <button
              type="button"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                isCreatingPrompt
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50",
              )}
              onClick={() => setIsCreatingPrompt((v) => !v)}
            >
              <TextAa className="h-4 w-4" />
              {t("dialog.newPrompt")}
            </button>
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              onClick={closeDialog}
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* Left sidebar */}
          <div className="w-48 shrink-0 overflow-y-auto border-r border-border/70 bg-muted/20 p-3">
            <AssetFoldersSidebar />
          </div>

          {/* Main content */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Prompt editor inline panel */}
            {isCreatingPrompt ? (
              <div className="border-b border-border p-4">
                <PromptEditor onClose={() => setIsCreatingPrompt(false)} />
              </div>
            ) : null}

            {/* Top bar: search + type filters */}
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
            </div>

            {/* Grid — relative container so bulk bar can be absolutely positioned */}
            <div className="relative min-h-0 flex-1 overflow-y-auto p-4">
              <AssetGrid onUploadClick={openFilePicker} />
              {/* Bulk action bar — floats at the bottom of the grid area */}
              {selectedAssetIds.size > 0 ? (
                <AssetBulkBar insertableCount={insertableCount} onInsert={handleInsert} />
              ) : null}
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex items-center justify-between border-t border-border/70 px-4 py-2.5">
          <StorageBar />
          {/* Keep a subtle selection count in the bottom bar too when not in trash view */}
          {!showTrash && selectedAssetIds.size > 0 ? (
            <span className="text-xs text-muted-foreground">
              {t("bulk.selectedCount", { count: selectedAssetIds.size })}
            </span>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
