import {
  ArrowsOutIcon,
  CheckIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  FilmStripIcon,
  FolderSimpleIcon,
  PencilSimpleIcon,
  PlusIcon,
  TextAaIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { memo, useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { useConfirm, usePrompt } from "@/components/common/dialogs";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDeleteAssets, useUpdateAsset } from "@/hooks/use-assets";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { AssetPreviewModal } from "./asset-preview-modal";
import { MoveToFolderDialog } from "./move-to-folder-dialog";
import type { AddAssetToCanvasHandler, AssetLibraryItem, UsePromptAssetHandler } from "./types";

interface AssetCardProps {
  asset: AssetLibraryItem;
  onAddAssetToCanvas?: AddAssetToCanvasHandler;
  onUsePrompt?: UsePromptAssetHandler;
}

function downloadFile(url: string, filename: string) {
  fetch(url)
    .then((res) => res.blob())
    .then((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    })
    .catch(() => {
      window.open(url, "_blank");
    });
}

export const AssetCard = memo(function AssetCard({
  asset,
  onAddAssetToCanvas,
  onUsePrompt,
}: AssetCardProps) {
  const { t } = useTranslation("assets");

  // Per-card selection state — only re-renders this card
  const isSelected = useAssetStore((s) => s.selectedAssetIds.has(asset.id));
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const toggleAssetSelection = useAssetStore((s) => s.toggleAssetSelection);
  const closeDialog = useAssetStore((s) => s.closeDialog);

  const confirm = useConfirm();
  const prompt = usePrompt();
  const deleteAssets = useDeleteAssets();
  const updateAsset = useUpdateAsset();
  const [isAdding, setIsAdding] = useState(false);

  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [hasMountedMoveDialog, setHasMountedMoveDialog] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [hasMountedPreview, setHasMountedPreview] = useState(false);
  const previewTriggerRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);

  const handleCardClick = () => {
    if (selectionMode) {
      toggleAssetSelection(asset.id);
    }
    // In default mode, card body click does nothing
  };

  const handleRename = async () => {
    const newTitle = await prompt({
      title: t("card.rename.title"),
      defaultValue: asset.title,
      returnFocusTo: moreTriggerRef.current,
    });
    if (newTitle === null) return;
    if (newTitle === asset.title) return;
    updateAsset.mutate({ assetId: asset.id, title: newTitle });
  };

  const handleDownload = () => {
    if (!asset.r2Url) return;
    downloadFile(asset.r2Url, asset.title);
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("card.confirmDelete.title"),
      description: t("card.confirmDelete.description"),
      tone: "destructive",
    });
    if (!ok) return;
    deleteAssets.mutate([asset.id]);
  };

  const handleAddToCanvas = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!asset.r2Url || isAdding || !onAddAssetToCanvas) return;
    setIsAdding(true);
    try {
      await onAddAssetToCanvas(asset);
      closeDialog();
    } catch (error) {
      console.error("Failed to add asset to canvas", error);
      toast.error(t("toast.addToCanvasFailed"));
    } finally {
      setIsAdding(false);
    }
  };

  const handleClosePreview = useCallback(() => {
    setPreviewOpen(false);
  }, []);

  const isPrompt = asset.type === "prompt";
  const hasFile = asset.type === "image" || asset.type === "video";
  const canAddToCanvas = !isPrompt && Boolean(onAddAssetToCanvas);

  const overlayBtnClass =
    "flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-black/80 focus-visible:opacity-100";

  return (
    <>
      <div
        role={selectionMode ? "checkbox" : undefined}
        aria-checked={selectionMode ? isSelected : undefined}
        tabIndex={selectionMode ? 0 : undefined}
        className={cn(
          "group relative flex flex-col overflow-hidden rounded-lg border bg-card text-left transition-colors",
          selectionMode ? "cursor-pointer" : "cursor-default",
          isSelected && selectionMode
            ? "border-primary ring-2 ring-primary"
            : "border-border hover:border-primary/50",
        )}
        onClick={handleCardClick}
        onKeyDown={(e) => {
          if (selectionMode && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            toggleAssetSelection(asset.id);
          }
        }}
      >
        {/* Preview area */}
        <div className="relative aspect-square w-full overflow-hidden bg-muted/30">
          {asset.type === "prompt" ? (
            <div className="flex h-full flex-col gap-1.5 p-3">
              <TextAaIcon className="h-4 w-4 text-muted-foreground" />
              <p className="line-clamp-4 text-xs text-muted-foreground">{asset.content}</p>
            </div>
          ) : asset.type === "video" ? (
            asset.r2Url ? (
              <MediaThumbnail
                src={asset.r2Url}
                mediaType="video"
                coverSrc={asset.thumbnailR2Url}
                imagePreset="assetCard"
                videoPreset="assetCard"
                alt={asset.title}
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="flex h-full items-center justify-center">
                <FilmStripIcon className="h-8 w-8 text-muted-foreground" />
              </div>
            )
          ) : asset.r2Url ? (
            <OptimizedCdnImage
              src={asset.r2Url}
              preset="assetCard"
              alt={asset.title}
              className="h-full w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : null}

          {asset.type === "video" ? (
            <div className="absolute bottom-1.5 right-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
              Video
            </div>
          ) : null}

          {/* ── SELECTION MODE: checkbox top-left ── */}
          {selectionMode ? (
            <div
              className={cn(
                "pointer-events-none absolute left-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded border",
                isSelected ? "border-primary bg-primary" : "border-white/60 bg-black/50",
              )}
            >
              {isSelected ? (
                <CheckIcon className="h-3 w-3 text-primary-foreground" weight="bold" />
              ) : null}
            </div>
          ) : null}

          {/* ── DEFAULT MODE: hover action buttons ── */}
          {!selectionMode ? (
            <div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/20" />
          ) : null}

          {!selectionMode ? (
            <>
              {/* Top-left: Add to canvas (hidden for prompts) */}
              {canAddToCanvas ? (
                <button
                  type="button"
                  title={t("card.addToCanvas")}
                  aria-label={t("card.addToCanvas")}
                  className={cn(
                    overlayBtnClass,
                    "absolute left-1.5 top-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity",
                    "bg-primary text-primary-foreground hover:bg-primary/90",
                  )}
                  onClick={handleAddToCanvas}
                  disabled={isAdding}
                >
                  {isAdding ? (
                    <BerryonLoader size="inline" />
                  ) : (
                    <PlusIcon className="h-4 w-4" weight="bold" />
                  )}
                </button>
              ) : null}

              {/* Top-right: More menu.
                  - data-[state=open]:opacity-100 pins the trigger visible while
                    the menu is open (otherwise moving onto the portal-rendered
                    menu drops group-hover and the trigger blinks away).
                  - sideOffset keeps the menu away from the trigger so they
                    don't overlap when Radix flips side on collision. */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    ref={moreTriggerRef}
                    aria-label={t("card.more")}
                    className={cn(
                      overlayBtnClass,
                      "absolute right-1.5 top-1.5 z-10",
                      "opacity-0 transition-opacity group-hover:opacity-100 data-[state=open]:opacity-100",
                    )}
                  >
                    <DotsThreeIcon className="h-4 w-4" weight="bold" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="bottom" sideOffset={4} className="z-[410]">
                  <DropdownMenuItem onClick={handleRename}>
                    <PencilSimpleIcon className="h-4 w-4" />
                    {t("card.actions.rename")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setHasMountedMoveDialog(true);
                      setMoveDialogOpen(true);
                    }}
                  >
                    <FolderSimpleIcon className="h-4 w-4" />
                    {t("card.actions.moveTo")}
                  </DropdownMenuItem>
                  {hasFile && asset.r2Url ? (
                    <DropdownMenuItem onClick={handleDownload}>
                      <DownloadSimpleIcon className="h-4 w-4" />
                      {t("card.actions.download")}
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleDelete}
                    className="text-destructive focus:text-destructive"
                  >
                    <TrashIcon className="h-4 w-4" />
                    {t("card.actions.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Bottom-right: Preview */}
              <button
                type="button"
                ref={previewTriggerRef}
                title={t("card.preview")}
                aria-label={t("card.preview")}
                className={cn(
                  overlayBtnClass,
                  "absolute bottom-1.5 right-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity",
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  setHasMountedPreview(true);
                  setPreviewOpen(true);
                }}
              >
                <ArrowsOutIcon className="h-4 w-4" />
              </button>
            </>
          ) : null}
        </div>

        {/* Title */}
        <div className="border-t border-border/50 px-2.5 py-2">
          <p className="truncate text-xs font-medium text-foreground">{asset.title}</p>
        </div>
      </div>

      {/* Move-to-folder dialog (lazy-mounted on first open to avoid N idle Dialog roots per grid) */}
      {hasMountedMoveDialog ? (
        <MoveToFolderDialog
          open={moveDialogOpen}
          onClose={() => setMoveDialogOpen(false)}
          assetIds={[asset.id]}
        />
      ) : null}

      {/* Preview modal (lazy-mounted on first open; stays mounted so Radix handles close focus cleanly) */}
      {hasMountedPreview ? (
        <AssetPreviewModal
          asset={previewOpen ? asset : null}
          triggerRef={previewTriggerRef}
          onAddAssetToCanvas={onAddAssetToCanvas}
          onUsePrompt={onUsePrompt}
          onClose={handleClosePreview}
        />
      ) : null}
    </>
  );
});
