import { FolderSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useConfirm } from "@/components/common/dialogs";
import { useDeleteAssets } from "@/hooks/use-assets";
import { useAssetStore } from "@/stores/use-asset-store";
import { MoveToFolderDialog } from "./move-to-folder-dialog";

interface AssetBulkBarProps {
  canInsertToCanvas: boolean;
  /** IDs of assets that can be inserted (image/video only, not prompts) */
  insertableCount: number;
  onInsert: () => void;
}

export function AssetBulkBar({ canInsertToCanvas, insertableCount, onInsert }: AssetBulkBarProps) {
  const { t } = useTranslation("assets");
  const selectedAssetIds = useAssetStore((s) => s.selectedAssetIds);
  const clearSelection = useAssetStore((s) => s.clearSelection);

  const confirm = useConfirm();
  const deleteAssets = useDeleteAssets();
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);

  const count = selectedAssetIds.size;
  const selectedIds = Array.from(selectedAssetIds);

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("bulk.confirmDelete.title", { count }),
      description: t("bulk.confirmDelete.description"),
      tone: "destructive",
    });
    if (!ok) return;
    deleteAssets.mutate(selectedIds, { onSuccess: clearSelection });
  };

  const iconBtnClass =
    "flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-40";

  return (
    <>
      <div className="flex items-center gap-1 px-4 py-2.5">
        <span className="mr-2 text-xs text-muted-foreground">
          {t("selection.count", { count })}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={iconBtnClass}
            title={t("bulk.moveToFolder")}
            onClick={() => setMoveDialogOpen(true)}
            disabled={count === 0}
          >
            <FolderSimpleIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={`${iconBtnClass} hover:text-destructive`}
            title={t("bulk.delete")}
            onClick={handleDelete}
            disabled={count === 0 || deleteAssets.isPending}
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
        {canInsertToCanvas ? (
          <>
            <span className="mx-2 h-5 w-px bg-border" />
            <button
              type="button"
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
              onClick={onInsert}
              disabled={insertableCount === 0}
            >
              {t("bulk.insertToCanvas", { count: insertableCount })}
            </button>
          </>
        ) : null}
      </div>

      <MoveToFolderDialog
        open={moveDialogOpen}
        onClose={() => setMoveDialogOpen(false)}
        assetIds={selectedIds}
      />
    </>
  );
}
