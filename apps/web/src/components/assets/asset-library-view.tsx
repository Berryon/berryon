import { MoodboardLibraryView } from "@/components/moodboards/moodboard-library-view";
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

type AssetLibraryPresentation = "dialog" | "page";

interface AssetLibraryViewProps {
  presentation: AssetLibraryPresentation;
  mode?: "canvas" | "manage";
  enabled?: boolean;
  onClose?: () => void;
  onAddAssetToCanvas?: AddAssetToCanvasHandler;
  onInsertAssetsToCanvas?: InsertAssetsToCanvasHandler;
  onUsePrompt?: UsePromptAssetHandler;
}

export function AssetLibraryView({
  presentation,
  mode = "manage",
  enabled = true,
  onClose,
  onAddAssetToCanvas,
  onInsertAssetsToCanvas,
  onUsePrompt,
}: AssetLibraryViewProps) {
  const { t } = useTranslation("assets");
  const typeFilter = useAssetStore((s) => s.typeFilter);
  const setTypeFilter = useAssetStore((s) => s.setTypeFilter);
  const selectedAssetIds = useAssetStore((s) => s.selectedAssetIds);
  const setSearch = useAssetStore((s) => s.setSearch);
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const enterSelectionMode = useAssetStore((s) => s.enterSelectionMode);
  const exitSelectionMode = useAssetStore((s) => s.exitSelectionMode);
  const isCanvasMode =
    mode === "canvas" && Boolean(onAddAssetToCanvas) && Boolean(onInsertAssetsToCanvas);
  const isPage = presentation === "page";
  const [section, setSection] = useState<"assets" | "moodboards">("assets");
  const assetsEnabled = enabled && (!isPage || section === "assets");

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
    enabled: assetsEnabled,
  });
  const items = listData?.items ?? [];
  const insertableCount = items.filter(
    (item) => selectedAssetIds.has(item.id) && (item.type === "image" || item.type === "video"),
  ).length;

  const { handleFiles, openFilePicker, inputRef } = useAssetUpload();
  const [promptDialogOpen, setPromptDialogOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearch(value), 300);
  };

  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectionMode) {
        e.preventDefault();
        e.stopPropagation();
        exitSelectionMode();
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [enabled, selectionMode, exitSelectionMode]);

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
      onClose?.();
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
    <div className={cn("flex min-h-0 flex-1 flex-col", isPage && "h-full")}>
      <AssetUploadInput inputRef={inputRef} handleFiles={handleFiles} />

      <div
        className={cn(
          "flex shrink-0 items-center justify-between border-b border-border px-5 py-3.5",
          isPage && "gap-4 border-border/70 px-0 pb-4 pt-0",
        )}
      >
        {selectionMode ? (
          <>
            <div>
              <span
                className={cn(
                  "text-[15px] font-semibold text-foreground",
                  isPage && "text-xl tracking-tight",
                )}
              >
                {t("selection.count", { count: selectedCount })}
              </span>
              {isPage ? (
                <p className="mt-1 text-sm text-muted-foreground">{t("page.selectionSubtitle")}</p>
              ) : null}
            </div>
            <button
              type="button"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground",
                isPage && "h-9 rounded-full px-4",
              )}
              onClick={exitSelectionMode}
            >
              {t("selection.done")}
            </button>
          </>
        ) : (
          <>
            <div>
              <span
                className={cn(
                  "text-[15px] font-semibold text-foreground",
                  isPage && "text-xl tracking-tight",
                )}
              >
                {isPage ? t("page.title") : t("dialog.title")}
              </span>
              {isPage ? (
                <p className="mt-1 text-sm text-muted-foreground">{t("page.subtitle")}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isPage ? (
                <div className="mr-1 flex h-9 items-center rounded-full bg-muted/55 p-1">
                  <button
                    type="button"
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                      section === "assets"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setSection("assets")}
                  >
                    {t("page.sections.assets")}
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                      section === "moodboards"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setSection("moodboards")}
                  >
                    {t("page.sections.moodboards")}
                  </button>
                </div>
              ) : null}

              {section === "assets" ? (
                <>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90",
                          isPage && "h-9 rounded-full px-4",
                        )}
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

                  <button
                    type="button"
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground",
                      isPage && "h-9 rounded-full px-4",
                    )}
                    onClick={enterSelectionMode}
                  >
                    {t("selection.enter")}
                  </button>
                </>
              ) : null}

              {onClose && !isPage ? (
                <button
                  type="button"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  onClick={onClose}
                  aria-label="Close"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>

      {isPage && section === "moodboards" ? (
        <MoodboardLibraryView />
      ) : (
        <div className={cn("flex min-h-0 flex-1", isPage && "border-b border-border/70")}>
          <div
            className={cn(
              "w-48 shrink-0 overflow-y-auto border-r border-border/70 bg-muted/20 p-3",
              isPage && "w-56 bg-transparent py-4 pl-0 pr-4",
            )}
          >
            <AssetFoldersSidebar />
          </div>

          <div className="relative flex min-w-0 flex-1 flex-col">
            <div
              className={cn(
                "flex items-center gap-3 border-b border-border/70 px-4 py-2.5",
                isPage && "px-5 py-3",
              )}
            >
              <input
                className={cn(
                  "flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground",
                  isPage && "h-10 rounded-full px-4",
                )}
                placeholder={t("dialog.search")}
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
              <div
                className={cn(
                  "flex items-center rounded-lg bg-muted/55 p-0.5",
                  isPage && "h-10 rounded-full p-1",
                )}
              >
                {filterTabs.map((tab) => (
                  <button
                    key={tab.key ?? "all"}
                    type="button"
                    className={cn(
                      "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                      isPage && "rounded-full px-3.5",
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

            <div className={cn("min-h-0 flex-1 overflow-y-auto p-4", isPage && "px-5 py-5")}>
              <AssetGrid
                onUploadClick={openFilePicker}
                onAddAssetToCanvas={onAddAssetToCanvas}
                onUsePrompt={onUsePrompt}
                enabled={assetsEnabled}
              />
            </div>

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
      )}

      {section === "assets" ? (
        <div className={cn("border-t border-border/70 px-4 py-2.5", isPage && "px-0 py-3")}>
          <StorageBar />
        </div>
      ) : null}

      <PromptEditorDialog open={promptDialogOpen} onClose={() => setPromptDialogOpen(false)} />
    </div>
  );
}
