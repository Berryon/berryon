import {
  CopyIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  FolderSimpleIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type RefObject, useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CdnImage } from "@/components/common/cdn-image";
import { useConfirm, usePrompt } from "@/components/common/dialogs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDeleteAssets, useUpdateAsset } from "@/hooks/use-assets";
import { isComposingKey } from "@/lib/ime-keyboard";
import { useAssetStore } from "@/stores/use-asset-store";
import { MoveToFolderDialog } from "./move-to-folder-dialog";
import type { AddAssetToCanvasHandler, AssetLibraryItem, UsePromptAssetHandler } from "./types";

interface AssetPreviewModalProps {
  asset: AssetLibraryItem | null;
  onAddAssetToCanvas?: AddAssetToCanvasHandler;
  onUsePrompt?: UsePromptAssetHandler;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / 1024 ** i).toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 30) return `${diffDays} days ago`;
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `${months} month${months > 1 ? "s" : ""} ago`;
  }
  const years = Math.floor(diffDays / 365);
  return `${years} year${years > 1 ? "s" : ""} ago`;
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

export function AssetPreviewModal({
  asset,
  onAddAssetToCanvas,
  onUsePrompt,
  onClose,
  triggerRef,
}: AssetPreviewModalProps) {
  const { t } = useTranslation("assets");
  const closeAssetDialog = useAssetStore((s) => s.closeDialog);

  const confirm = useConfirm();
  const prompt = usePrompt();
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);

  const deleteAssets = useDeleteAssets();
  const updateAsset = useUpdateAsset();

  const handleRename = async () => {
    if (!asset) return;
    const newTitle = await prompt({
      title: t("card.rename.title"),
      defaultValue: asset.title,
      returnFocusTo: moreTriggerRef.current,
    });
    if (newTitle === null) return;
    if (newTitle === asset.title) return;
    updateAsset.mutate({ assetId: asset.id, title: newTitle });
  };

  const handleDelete = async () => {
    if (!asset) return;
    const ok = await confirm({
      title: t("card.confirmDelete.title"),
      description: t("card.confirmDelete.description"),
      tone: "destructive",
    });
    if (!ok) return;
    deleteAssets.mutate([asset.id], { onSuccess: onClose });
  };

  const handleDownload = () => {
    if (!asset?.r2Url) return;
    downloadFile(asset.r2Url, asset.title);
  };

  const handleAddToCanvas = useCallback(async () => {
    if (!asset?.r2Url || isAdding || !onAddAssetToCanvas) return;
    setIsAdding(true);
    try {
      await onAddAssetToCanvas(asset);
      onClose();
      closeAssetDialog();
    } catch (error) {
      console.error("Failed to add asset to canvas", error);
      toast.error(t("toast.addToCanvasFailed"));
    } finally {
      setIsAdding(false);
    }
  }, [asset, onAddAssetToCanvas, isAdding, onClose, closeAssetDialog, t]);

  const promptContent = asset?.type === "prompt" ? (asset.content ?? "") : "";

  const handleCopyPrompt = useCallback(async () => {
    const text = promptContent.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const content = contentRef.current;
      if (!content) return;
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.readOnly = true;
      textarea.style.cssText = "position:fixed;opacity:0";
      const focused = document.activeElement;
      content.appendChild(textarea);
      try {
        textarea.select();
        if (!document.execCommand("copy")) throw new Error("Copy failed");
      } catch {
        toast.error(t("preview.copyFailed"));
        return;
      } finally {
        textarea.remove();
        if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
      }
    }
    toast.success(t("preview.promptCopied"));
  }, [promptContent, t]);

  const handleUsePrompt = useCallback(() => {
    const text = promptContent.trim();
    if (!text || !onUsePrompt) return;
    onUsePrompt(text);
    toast.success(t("preview.promptUsed"));
    onClose();
    closeAssetDialog();
  }, [promptContent, onUsePrompt, t, onClose, closeAssetDialog]);

  const isPrompt = asset?.type === "prompt";
  const hasFile = asset?.type === "image" || asset?.type === "video";
  const canAddToCanvas = !isPrompt && Boolean(onAddAssetToCanvas);
  const canUsePrompt = isPrompt && Boolean(onUsePrompt);

  // Build meta string
  const metaParts: string[] = [];
  if (asset?.width && asset?.height) {
    metaParts.push(`${asset.width} × ${asset.height}`);
  }
  if (asset?.fileSize) {
    metaParts.push(formatBytes(asset.fileSize));
  }
  if (asset?.createdAt) {
    metaParts.push(formatRelativeDate(asset.createdAt));
  }
  const metaString = metaParts.join(" · ");

  return (
    <>
      <Dialog
        open={asset !== null}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <DialogContent
          ref={contentRef}
          onCloseAutoFocus={(event) => {
            if (triggerRef?.current?.isConnected) {
              event.preventDefault();
              triggerRef.current.focus({ preventScroll: true });
            }
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            contentRef.current?.focus();
          }}
          onKeyDown={(event) => {
            // Native controls and portaled menus handle their own keys.
            if (
              event.target !== event.currentTarget ||
              event.defaultPrevented ||
              event.repeat ||
              event.altKey ||
              event.shiftKey ||
              isComposingKey(event.nativeEvent)
            )
              return;
            if (event.metaKey || event.ctrlKey) {
              if (
                event.key.toLowerCase() === "c" &&
                isPrompt &&
                !window.getSelection()?.toString()
              ) {
                event.preventDefault();
                void handleCopyPrompt();
              }
            } else if (event.key === "Enter" && canAddToCanvas) {
              event.preventDefault();
              void handleAddToCanvas();
            }
          }}
          hideCloseButton
          srTitle={t("preview.a11yTitle")}
          srDescription={t("preview.a11yDescription")}
          style={{ zIndex: 450 }}
          className="flex h-[min(80vh,760px)] w-[min(88vw,1040px)] flex-col gap-0 overflow-hidden border border-border bg-[rgba(17,17,20,0.92)] p-0 backdrop-blur-xl sm:max-w-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
              {asset?.title}
            </span>
            <div className="flex items-center gap-1">
              {/* More menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                    ref={moreTriggerRef}
                    aria-label={t("card.more")}
                  >
                    <DotsThreeIcon className="h-4 w-4" weight="bold" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="bottom" className="z-[460]">
                  <DropdownMenuItem onClick={handleRename}>
                    <PencilSimpleIcon className="h-4 w-4" />
                    {t("card.actions.rename")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setMoveDialogOpen(true)}>
                    <FolderSimpleIcon className="h-4 w-4" />
                    {t("card.actions.moveTo")}
                  </DropdownMenuItem>
                  {hasFile && asset?.r2Url ? (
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

              {/* Close button */}
              <button
                type="button"
                aria-label={t("preview.close")}
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent/70 hover:text-foreground"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Stage */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-background p-6">
            {asset?.type === "image" && asset.r2Url ? (
              <CdnImage
                src={asset.r2Url}
                alt={asset.title}
                className="max-h-full max-w-full rounded-lg object-contain"
              />
            ) : asset?.type === "video" && asset.r2Url ? (
              // biome-ignore lint/a11y/useMediaCaption: user-uploaded asset has no caption track
              <video
                src={asset.r2Url}
                controls
                className="max-h-full max-w-full rounded-lg"
                crossOrigin="anonymous"
              />
            ) : asset?.type === "prompt" ? (
              <div className="flex max-w-2xl flex-col items-center gap-4 overflow-y-auto">
                <p className="select-text text-center text-lg leading-relaxed text-foreground">
                  {asset.content}
                </p>
              </div>
            ) : null}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
            <div className="text-[11px] text-muted-foreground">{metaString}</div>
            <div className="flex items-center gap-2">
              {hasFile ? (
                <Button variant="ghost" size="sm" onClick={handleDownload}>
                  <DownloadSimpleIcon className="mr-1.5 h-3.5 w-3.5" />
                  {t("card.actions.download")}
                </Button>
              ) : null}
              {isPrompt ? (
                <Button variant="ghost" size="sm" onClick={handleCopyPrompt}>
                  <CopyIcon className="mr-1.5 h-3.5 w-3.5" />
                  {t("preview.copyPrompt")}
                </Button>
              ) : null}
              {canUsePrompt ? (
                <Button size="sm" onClick={handleUsePrompt}>
                  <PlusIcon className="mr-1.5 h-3.5 w-3.5" />
                  {t("preview.usePrompt")}
                </Button>
              ) : null}
              {canAddToCanvas ? (
                <Button size="sm" onClick={handleAddToCanvas} disabled={isAdding}>
                  <PlusIcon className="mr-1.5 h-3.5 w-3.5" />
                  {t("card.addToCanvas")}
                </Button>
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {asset ? (
        <MoveToFolderDialog
          open={moveDialogOpen}
          onClose={() => setMoveDialogOpen(false)}
          assetIds={[asset.id]}
        />
      ) : null}
    </>
  );
}
