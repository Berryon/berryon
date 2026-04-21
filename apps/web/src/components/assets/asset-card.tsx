import { CdnImage } from "@/components/common/cdn-image";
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
import {
  Check,
  DotsThree,
  DownloadSimple,
  FilmStrip,
  FolderSimple,
  PencilSimple,
  TextAa,
  Trash,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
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
  };
}

function downloadFile(url: string, filename: string) {
  // Fetch as blob to force download (works around Content-Disposition issues)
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
      // Fallback: open in new tab
      window.open(url, "_blank");
    });
}

export function AssetCard({ asset }: AssetCardProps) {
  const { t } = useTranslation("assets");

  // Subscribe to ONLY this card's selection state — prevents all-cards re-render
  const isSelected = useAssetStore((s) => s.selectedAssetIds.has(asset.id));
  const toggleAssetSelection = useAssetStore((s) => s.toggleAssetSelection);
  const setAssetSelection = useAssetStore((s) => s.setAssetSelection);

  const deleteAssets = useDeleteAssets();
  const updateAsset = useUpdateAsset();
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);

  const handleClick = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) {
      toggleAssetSelection(asset.id);
    } else {
      setAssetSelection(asset.id);
    }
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

  return (
    <>
      <button
        type="button"
        className={cn(
          "group relative flex flex-col overflow-hidden rounded-lg border bg-card text-left transition-colors",
          isSelected
            ? "border-primary ring-2 ring-primary"
            : "border-border hover:border-primary/50",
        )}
        onClick={handleClick}
      >
        {/* Checkbox — top-left, visible on hover or when selected */}
        <div
          className={cn(
            "pointer-events-none absolute left-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded border border-white/30 bg-black/50 transition-opacity",
            isSelected
              ? "opacity-100 bg-primary border-primary"
              : "opacity-0 group-hover:opacity-100",
          )}
        >
          {isSelected ? <Check className="h-3 w-3 text-primary-foreground" weight="bold" /> : null}
        </div>

        {/* 3-dot menu — top-right, visible on hover */}
        <div
          className="absolute right-1.5 top-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex h-6 w-6 items-center justify-center rounded bg-black/70 text-white hover:bg-black/90"
                aria-label="Asset actions"
              >
                <DotsThree className="h-4 w-4" weight="bold" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="bottom">
              <DropdownMenuItem onClick={handleRename}>
                <PencilSimple className="h-4 w-4" />
                {t("card.actions.rename")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setMoveDialogOpen(true)}>
                <FolderSimple className="h-4 w-4" />
                {t("card.actions.moveTo")}
              </DropdownMenuItem>
              {(asset.type === "image" || asset.type === "video") && asset.r2Url ? (
                <DropdownMenuItem onClick={handleDownload}>
                  <DownloadSimple className="h-4 w-4" />
                  {t("card.actions.download")}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleDelete}
                className="text-destructive focus:text-destructive"
              >
                <Trash className="h-4 w-4" />
                {t("card.actions.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Preview area */}
        <div className="relative aspect-square w-full overflow-hidden bg-muted/30">
          {asset.type === "prompt" ? (
            <div className="flex h-full flex-col gap-1.5 p-3">
              <TextAa className="h-4 w-4 text-muted-foreground" />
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
                <FilmStrip className="h-8 w-8 text-muted-foreground" />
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
        </div>

        {/* Title */}
        <div className="border-t border-border/50 px-2.5 py-2">
          <p className="truncate text-xs font-medium text-foreground">{asset.title}</p>
        </div>
      </button>

      {/* Move-to-folder dialog */}
      <MoveToFolderDialog
        open={moveDialogOpen}
        onClose={() => setMoveDialogOpen(false)}
        assetIds={[asset.id]}
      />
    </>
  );
}
