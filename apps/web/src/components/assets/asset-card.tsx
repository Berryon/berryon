import { CdnImage } from "@/components/common/cdn-image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useDeleteAssets,
  usePermanentDeleteAssets,
  useRestoreAssets,
  useUpdateAsset,
} from "@/hooks/use-assets";
import { requestCanvasSave } from "@/lib/canvas-events";
import { addImageFromUrl, addVideoFromUrl } from "@/lib/image-assets";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import {
  ArrowCounterClockwiseIcon,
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
  TrashSimpleIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { AssetPreviewModal } from "./asset-preview-modal";
import { MoveToFolderDialog } from "./move-to-folder-dialog";

interface AssetCardProps {
  asset: {
    id: string;
    type: string;
    title: string;
    r2Url?: string | null;
    content?: string | null;
    width?: number | null;
    height?: number | null;
    fileSize?: number | null;
    createdAt?: string | null;
  };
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

export function AssetCard({ asset }: AssetCardProps) {
  const { t } = useTranslation("assets");
  const editor = useEditor();

  // Per-card selection state — only re-renders this card
  const isSelected = useAssetStore((s) => s.selectedAssetIds.has(asset.id));
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const showTrash = useAssetStore((s) => s.showTrash);
  const toggleAssetSelection = useAssetStore((s) => s.toggleAssetSelection);
  const closeDialog = useAssetStore((s) => s.closeDialog);

  const deleteAssets = useDeleteAssets();
  const restoreAssets = useRestoreAssets();
  const permanentDelete = usePermanentDeleteAssets();
  const updateAsset = useUpdateAsset();
  const [isAdding, setIsAdding] = useState(false);

  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const handleCardClick = () => {
    if (selectionMode) {
      toggleAssetSelection(asset.id);
    }
    // In default mode, card body click does nothing
  };

  const handleRename = () => {
    const newTitle = window.prompt(t("card.actions.rename"), asset.title);
    if (newTitle?.trim() && newTitle.trim() !== asset.title) {
      updateAsset.mutate({ assetId: asset.id, title: newTitle.trim() });
    }
  };

  const handleDownload = () => {
    if (!asset.r2Url) return;
    downloadFile(asset.r2Url, asset.title);
  };

  const handleDelete = () => {
    deleteAssets.mutate([asset.id]);
  };

  const handleRestore = () => {
    restoreAssets.mutate([asset.id]);
  };

  const handlePermanentDelete = () => {
    const confirmed = window.confirm(t("trash.confirmDelete", { count: 1 }));
    if (!confirmed) return;
    permanentDelete.mutate([asset.id]);
  };

  const handleAddToCanvas = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!asset.r2Url || isAdding) return;
    setIsAdding(true);
    try {
      const meta = { name: asset.title };
      if (asset.type === "video") {
        await addVideoFromUrl(editor, asset.r2Url, meta);
      } else {
        await addImageFromUrl(editor, asset.r2Url, meta);
      }
      requestCanvasSave();
      closeDialog();
    } catch (error) {
      console.error("Failed to add asset to canvas", error);
      toast.error(t("toast.addToCanvasFailed"));
    } finally {
      setIsAdding(false);
    }
  };

  const isPrompt = asset.type === "prompt";
  const hasFile = asset.type === "image" || asset.type === "video";

  const overlayBtnClass =
    "flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/80";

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
              <video
                src={asset.r2Url}
                className="h-full w-full object-cover"
                muted
                preload="metadata"
              />
            ) : (
              <div className="flex h-full items-center justify-center">
                <FilmStripIcon className="h-8 w-8 text-muted-foreground" />
              </div>
            )
          ) : asset.r2Url ? (
            <CdnImage src={asset.r2Url} alt={asset.title} className="h-full w-full object-cover" />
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
                isSelected
                  ? "border-primary bg-primary"
                  : "border-white/60 bg-black/50",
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

          {!selectionMode && showTrash ? (
            <>
              {/* Trash mode: restore + permanent delete */}
              <button
                type="button"
                title={t("bulk.restore")}
                aria-label={t("bulk.restore")}
                className={cn(
                  overlayBtnClass,
                  "absolute left-1.5 top-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity",
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  handleRestore();
                }}
                disabled={restoreAssets.isPending}
              >
                <ArrowCounterClockwiseIcon className="h-4 w-4" weight="bold" />
              </button>

              <button
                type="button"
                title={t("bulk.deletePermanently")}
                aria-label={t("bulk.deletePermanently")}
                className={cn(
                  overlayBtnClass,
                  "absolute right-1.5 top-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity",
                  "hover:bg-destructive/90 hover:text-destructive-foreground",
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  handlePermanentDelete();
                }}
                disabled={permanentDelete.isPending}
              >
                <TrashSimpleIcon className="h-4 w-4" weight="bold" />
              </button>
            </>
          ) : null}

          {!selectionMode && !showTrash ? (
            <>
              {/* Top-left: Add to canvas (hidden for prompts) */}
              {!isPrompt ? (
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
                  <PlusIcon className="h-4 w-4" weight="bold" />
                </button>
              ) : null}

              {/* Top-right: More menu.
                  Stays visible while menu is open — otherwise moving the pointer
                  onto the portal-rendered menu kills group-hover and the trigger
                  (plus the menu) blinks away. `data-[state=open]:opacity-100`
                  pins the trigger visible while Radix sets data-state="open". */}
              <div
                className="absolute right-1.5 top-1.5 z-10"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("card.more")}
                      className={cn(
                        overlayBtnClass,
                        "opacity-0 transition-opacity group-hover:opacity-100 data-[state=open]:opacity-100",
                      )}
                    >
                      <DotsThreeIcon className="h-4 w-4" weight="bold" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="bottom">
                    <DropdownMenuItem onClick={handleRename}>
                      <PencilSimpleIcon className="h-4 w-4" />
                      {t("card.actions.rename")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setMoveDialogOpen(true)}>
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
              </div>

              {/* Bottom-right: Preview */}
              <button
                type="button"
                title={t("card.preview")}
                aria-label={t("card.preview")}
                className={cn(
                  overlayBtnClass,
                  "absolute bottom-1.5 right-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity",
                )}
                onClick={(e) => {
                  e.stopPropagation();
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

      {/* Move-to-folder dialog */}
      <MoveToFolderDialog
        open={moveDialogOpen}
        onClose={() => setMoveDialogOpen(false)}
        assetIds={[asset.id]}
      />

      {/* Preview modal */}
      <AssetPreviewModal
        asset={previewOpen ? asset : null}
        onClose={() => setPreviewOpen(false)}
      />
    </>
  );
}
