import { Folder, FolderMinus, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePrompt } from "@/components/common/dialogs";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAssetFolders, useCreateFolder, useUpdateAsset } from "@/hooks/use-assets";
import { assetFolderPath } from "@/lib/asset-folder-tree";

interface MoveToFolderDialogProps {
  open: boolean;
  onClose: () => void;
  assetIds: string[];
}

export function MoveToFolderDialog({ open, onClose, assetIds }: MoveToFolderDialogProps) {
  const { t } = useTranslation("assets");
  const prompt = usePrompt();
  const { data: folders } = useAssetFolders();
  const updateAsset = useUpdateAsset();
  const createFolder = useCreateFolder();
  const [isMoving, setIsMoving] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null | undefined>(undefined);

  const handleMove = async (folderId: string | null) => {
    if (isMoving) return;
    setIsMoving(true);
    try {
      // Move each asset one by one — batch endpoint is a future enhancement
      await Promise.all(assetIds.map((assetId) => updateAsset.mutateAsync({ assetId, folderId })));
      onClose();
    } catch {
      toast.error("Failed to move assets");
    } finally {
      setIsMoving(false);
    }
  };

  const handleNewFolderAndMove = async () => {
    const name = await prompt({
      title: t("folders.newFolder"),
      placeholder: t("folders.newFolderPlaceholder"),
    });
    if (name === null) return;
    setIsMoving(true);
    try {
      const res = await createFolder.mutateAsync(name);
      // @ts-expect-error -- mutation result shape varies; access data.id if available
      const newFolderId: string | undefined = res?.data?.id ?? res?.id;
      if (newFolderId) {
        await Promise.all(
          assetIds.map((assetId) => updateAsset.mutateAsync({ assetId, folderId: newFolderId })),
        );
      }
      onClose();
    } catch {
      toast.error("Failed to create folder and move assets");
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm gap-0 p-0 overflow-hidden" style={{ zIndex: 500 }}>
        <div className="p-4 border-b border-border">
          <DialogTitle className="text-sm font-semibold">
            {t("move.title", { count: assetIds.length })}
          </DialogTitle>
          <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
            {t("move.subtitle")}
          </DialogDescription>
        </div>

        <div className="max-h-60 overflow-y-auto p-2">
          {/* Remove from folder option */}
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={() => handleMove(null)}
            disabled={isMoving}
          >
            <FolderMinus className="h-4 w-4 shrink-0" />
            {t("move.removeFromFolder")}
          </button>

          {/* Folder list */}
          {folders?.map((folder) => (
            <button
              key={folder.id}
              type="button"
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-muted ${
                selectedFolderId === folder.id
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setSelectedFolderId(folder.id)}
              onDoubleClick={() => handleMove(folder.id)}
              disabled={isMoving}
            >
              <Folder className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate text-left">
                {assetFolderPath(folders ?? [], folder.id)
                  .map((item) => item.name)
                  .join(" / ")}
              </span>
            </button>
          ))}
        </div>

        <div className="border-t border-border p-2">
          {/* New folder and move */}
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={handleNewFolderAndMove}
            disabled={isMoving}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {t("move.newFolderAndMove")}
          </button>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <button
            type="button"
            className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            onClick={onClose}
          >
            {t("move.cancel")}
          </button>
          <button
            type="button"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            onClick={() => selectedFolderId !== undefined && handleMove(selectedFolderId)}
            disabled={isMoving || selectedFolderId === undefined}
          >
            {t("move.move")}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
