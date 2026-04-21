import {
  useDeleteAssets,
  usePermanentDeleteAssets,
  useRestoreAssets,
} from "@/hooks/use-assets";
import { useAssetStore } from "@/stores/use-asset-store";
import {
  ArrowCounterClockwise,
  FolderSimple,
  Trash,
  TrashSimple,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MoveToFolderDialog } from "./move-to-folder-dialog";

interface AssetBulkBarProps {
  /** IDs of assets that can be inserted (image/video only, not prompts) */
  insertableCount: number;
  onInsert: () => void;
}

export function AssetBulkBar({ insertableCount, onInsert }: AssetBulkBarProps) {
  const { t } = useTranslation("assets");
  const selectedAssetIds = useAssetStore((s) => s.selectedAssetIds);
  const showTrash = useAssetStore((s) => s.showTrash);
  const clearSelection = useAssetStore((s) => s.clearSelection);

  const deleteAssets = useDeleteAssets();
  const restoreAssets = useRestoreAssets();
  const permanentDelete = usePermanentDeleteAssets();
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);

  const count = selectedAssetIds.size;
  if (count === 0) return null;

  const selectedIds = Array.from(selectedAssetIds);

  const handleDelete = () => {
    deleteAssets.mutate(selectedIds, { onSuccess: clearSelection });
  };

  const handleRestore = () => {
    restoreAssets.mutate(selectedIds, { onSuccess: clearSelection });
  };

  const handlePermanentDelete = () => {
    const confirmed = window.confirm(t("trash.confirmDelete", { count }));
    if (!confirmed) return;
    permanentDelete.mutate(selectedIds, { onSuccess: clearSelection });
  };

  const iconBtnClass =
    "flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-40";

  if (showTrash) {
    // Trash view: restore + permanent delete
    return (
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-xl border border-border/80 bg-popover/95 px-3 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.5)] backdrop-blur-sm">
        <span className="mr-2 border-r border-border pr-3 text-xs text-muted-foreground">
          <strong className="text-foreground">{count}</strong>{" "}
          {t("bulk.selectedCount", { count }).replace(`${count} `, "")}
        </span>
        <button
          type="button"
          className={iconBtnClass}
          title={t("bulk.restore")}
          onClick={handleRestore}
          disabled={restoreAssets.isPending}
        >
          <ArrowCounterClockwise className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={`${iconBtnClass} hover:text-destructive`}
          title={t("bulk.deletePermanently")}
          onClick={handlePermanentDelete}
          disabled={permanentDelete.isPending}
        >
          <TrashSimple className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // Normal view
  return (
    <>
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-xl border border-border/80 bg-popover/95 px-3 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.5)] backdrop-blur-sm">
        <span className="mr-2 border-r border-border pr-3 text-xs text-muted-foreground">
          <strong className="text-foreground">{count}</strong>{" "}
          {t("bulk.selectedCount", { count }).replace(`${count} `, "")}
        </span>
        <button
          type="button"
          className={iconBtnClass}
          title={t("bulk.moveToFolder")}
          onClick={() => setMoveDialogOpen(true)}
        >
          <FolderSimple className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={`${iconBtnClass} hover:text-destructive`}
          title={t("bulk.delete")}
          onClick={handleDelete}
          disabled={deleteAssets.isPending}
        >
          <Trash className="h-4 w-4" />
        </button>
        <span className="mx-1 h-5 w-px bg-border" />
        <button
          type="button"
          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
          onClick={onInsert}
          disabled={insertableCount === 0}
        >
          {t("bulk.insertToCanvas", { count: insertableCount })}
        </button>
      </div>

      <MoveToFolderDialog
        open={moveDialogOpen}
        onClose={() => setMoveDialogOpen(false)}
        assetIds={selectedIds}
      />
    </>
  );
}
