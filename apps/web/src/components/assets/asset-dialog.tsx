import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAssetList } from "@/hooks/use-assets";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { CaretDownIcon, TextAaIcon, UploadSimpleIcon, XIcon } from "@phosphor-icons/react";
import type { AssetType } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { AssetBulkBar } from "./asset-bulk-bar";
import { AssetFoldersSidebar } from "./asset-folders-sidebar";
import { AssetGrid } from "./asset-grid";
import { AssetUploadInput, useAssetUpload } from "./asset-upload";
import { PromptEditorDialog } from "./prompt-editor-dialog";
import { StorageBar } from "./storage-bar";
import type {
  AddAssetToCanvasHandler,
  InsertAssetsToCanvasHandler,
  UsePromptAssetHandler,
} from "./types";

interface AssetDialogProps {
  mode?: "canvas" | "manage";
  onAddAssetToCanvas?: AddAssetToCanvasHandler;
  onInsertAssetsToCanvas?: InsertAssetsToCanvasHandler;
  onUsePrompt?: UsePromptAssetHandler;
}

export function AssetDialog({
  mode = "canvas",
  onAddAssetToCanvas,
  onInsertAssetsToCanvas,
  onUsePrompt,
}: AssetDialogProps) {
  const { t } = useTranslation("assets");

  // Subscribe to individual fields
  const open = useAssetStore((s) => s.open);
  const dialogMode = useAssetStore((s) => s.mode);
  const closeDialog = useAssetStore((s) => s.closeDialog);
  const typeFilter = useAssetStore((s) => s.typeFilter);
  const setTypeFilter = useAssetStore((s) => s.setTypeFilter);
  const selectedAssetIds = useAssetStore((s) => s.selectedAssetIds);
  const setSearch = useAssetStore((s) => s.setSearch);
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const enterSelectionMode = useAssetStore((s) => s.enterSelectionMode);
  const exitSelectionMode = useAssetStore((s) => s.exitSelectionMode);
  const isCanvasMode =
    mode === "canvas" && Boolean(onAddAssetToCanvas) && Boolean(onInsertAssetsToCanvas);
  const isOpen = open && dialogMode === mode;

  // For the insertable count (image/video only, not prompts) we need to query the selected items' types.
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
    enabled: isOpen,
  });
  const items = listData?.items ?? [];
  const insertableCount = items.filter(
    (item) => selectedAssetIds.has(item.id) && (item.type === "image" || item.type === "video"),
  ).length;

  // Upload hook
  const { handleFiles, openFilePicker, inputRef } = useAssetUpload();

  // Prompt editor dialog state
  const [promptDialogOpen, setPromptDialogOpen] = useState(false);

  // Debounced search: local state + timer
  const [searchInput, setSearchInput] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const unmountCloseRef = useRef<ReturnType<typeof setTimeout>>();

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearch(value), 300);
  };

  // Clear debounce timer on unmount
  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  // The Zustand store is a module-level singleton that survives route
  // transitions. Clear this dialog's open state when its owning route unmounts,
  // but do not clear on mount because the app-level manage dialog is lazy-loaded
  // only after the sidebar click has already opened it. Defer the cleanup by a
  // tick so React StrictMode's mount probe can remount and cancel it.
  useEffect(() => {
    clearTimeout(unmountCloseRef.current);
    return () => {
      unmountCloseRef.current = setTimeout(() => {
        const state = useAssetStore.getState();
        if (state.open && state.mode === mode) {
          state.closeDialog();
        }
      }, 0);
    };
  }, [mode]);

  // Esc key: exit selection mode if active; otherwise let Dialog handle close
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectionMode) {
        e.preventDefault();
        e.stopPropagation();
        exitSelectionMode();
      }
    };
    // Use capture so we intercept before Dialog's own Esc handler
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [isOpen, selectionMode, exitSelectionMode]);

  const handleInsert = async () => {
    if (selectedAssetIds.size === 0 || !onInsertAssetsToCanvas) return;
    const toInsert = items.filter(
      (item) =>
        selectedAssetIds.has(item.id) &&
        (item.type === "image" || item.type === "video") &&
        item.r2Url,
    );
    if (toInsert.length === 0) return;
    try {
      await onInsertAssetsToCanvas(toInsert);
      closeDialog();
    } catch (error) {
      console.error("Failed to batch insert to canvas", error);
      toast.error(t("toast.addToCanvasFailed"));
    }
  };

  const filterTabs: Array<{ key: AssetType | null; label: string }> = [
    { key: null, label: t("filters.all") },
    { key: "image", label: t("filters.images") },
    { key: "video", label: t("filters.videos") },
    { key: "prompt", label: t("filters.prompts") },
  ];

  const selectedCount = selectedAssetIds.size;

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(v) => {
          if (!v) closeDialog();
        }}
      >
        <DialogContent
          hideCloseButton
          className="flex h-[min(84vh,880px)] w-[min(94vw,1360px)] max-w-none flex-col gap-0 overflow-hidden p-0"
        >
          {/* Hidden file input for upload */}
          <AssetUploadInput inputRef={inputRef} handleFiles={handleFiles} />

          {/* Accessible title */}
          <DialogTitle className="sr-only">{t("dialog.title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("dialog.title")}</DialogDescription>

          {/* Dialog header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            {selectionMode ? (
              // Selection mode header
              <>
                <span className="text-[15px] font-semibold text-foreground">
                  {t("selection.count", { count: selectedCount })}
                </span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                  onClick={exitSelectionMode}
                >
                  {t("selection.done")}
                </button>
              </>
            ) : (
              // Default header
              <>
                <span className="text-[15px] font-semibold text-foreground">
                  {t("dialog.title")}
                </span>
                <div className="flex items-center gap-2">
                  {/* New asset dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                      >
                        {t("dialog.newButton")}
                        <CaretDownIcon className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" side="bottom">
                      <DropdownMenuItem onClick={openFilePicker}>
                        <UploadSimpleIcon className="h-4 w-4" />
                        {t("dialog.uploadFiles")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setPromptDialogOpen(true)}>
                        <TextAaIcon className="h-4 w-4" />
                        {t("dialog.newPromptMenuItem")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Select button */}
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                    onClick={enterSelectionMode}
                  >
                    {t("selection.enter")}
                  </button>

                  {/* Close */}
                  <button
                    type="button"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    onClick={closeDialog}
                    aria-label="Close"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="flex min-h-0 flex-1">
            {/* Left sidebar */}
            <div className="w-48 shrink-0 overflow-y-auto border-r border-border/70 bg-muted/20 p-3">
              <AssetFoldersSidebar />
            </div>

            {/* Main content */}
            <div className="relative flex min-w-0 flex-1 flex-col">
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

              {/* Grid */}
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <AssetGrid
                  onUploadClick={openFilePicker}
                  onAddAssetToCanvas={onAddAssetToCanvas}
                  onUsePrompt={onUsePrompt}
                  enabled={isOpen}
                />
              </div>

              {/* Floating bulk bar — only in selection mode, hovering above grid bottom */}
              {selectionMode ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
                  <div className="pointer-events-auto rounded-full border border-border bg-popover/95 shadow-[0_16px_40px_rgba(0,0,0,0.6)] backdrop-blur-md">
                    <AssetBulkBar
                      canInsertToCanvas={isCanvasMode}
                      insertableCount={insertableCount}
                      onInsert={handleInsert}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Bottom bar: storage is always shown */}
          <div className="border-t border-border/70 px-4 py-2.5">
            <StorageBar />
          </div>
        </DialogContent>
      </Dialog>

      {/* Prompt editor — stacked dialog on top of asset dialog */}
      <PromptEditorDialog open={promptDialogOpen} onClose={() => setPromptDialogOpen(false)} />
    </>
  );
}
