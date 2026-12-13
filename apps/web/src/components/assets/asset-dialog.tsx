import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAssetStore } from "@/stores/use-asset-store";
import { AssetLibraryView } from "./asset-library-view";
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
  const open = useAssetStore((s) => s.open);
  const dialogMode = useAssetStore((s) => s.mode);
  const closeDialog = useAssetStore((s) => s.closeDialog);
  const isOpen = open && dialogMode === mode;
  const unmountCloseRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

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

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(value) => {
        if (!value) closeDialog();
      }}
    >
      <DialogContent
        hideCloseButton
        style={{ zIndex: 400 }}
        className="flex h-[min(84vh,880px)] w-[min(94vw,1360px)] max-w-none flex-col gap-0 overflow-hidden p-0"
        onEscapeKeyDown={(event) => {
          if (useAssetStore.getState().selectionMode) {
            event.preventDefault();
            if (!event.repeat) useAssetStore.getState().exitSelectionMode();
          }
        }}
      >
        <DialogTitle className="sr-only">{t("dialog.title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("dialog.title")}</DialogDescription>
        <AssetLibraryView
          presentation="dialog"
          mode={mode}
          enabled={isOpen}
          onClose={closeDialog}
          onAddAssetToCanvas={onAddAssetToCanvas}
          onInsertAssetsToCanvas={onInsertAssetsToCanvas}
          onUsePrompt={onUsePrompt}
        />
      </DialogContent>
    </Dialog>
  );
}
