import { AssetDialog } from "@/components/assets/asset-dialog";
import type { AssetLibraryItem } from "@/components/assets/types";
import { useCopyAssetToCanvas } from "@/hooks/use-assets";
import { requestCanvasSave } from "@/lib/canvas-events";
import { addImageFromUrl, addVideoFromUrl } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useCallback } from "react";
import { useEditor } from "tldraw";

export function CanvasAssetDialog() {
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const copyAssetToCanvas = useCopyAssetToCanvas();

  const addAssetToCanvas = useCallback(
    async (asset: AssetLibraryItem) => {
      if (!asset.r2Url || !projectId) return;

      const aiImage = await copyAssetToCanvas.mutateAsync({
        assetId: asset.id,
        projectId,
      });
      const meta = { name: asset.title, imageId: aiImage.id };
      if (asset.type === "video") {
        await addVideoFromUrl(editor, aiImage.r2Url, meta);
      } else {
        await addImageFromUrl(editor, aiImage.r2Url, meta);
      }
      requestCanvasSave();
    },
    [copyAssetToCanvas, editor, projectId],
  );

  const insertAssetsToCanvas = useCallback(
    async (assets: AssetLibraryItem[]) => {
      for (const asset of assets) {
        await addAssetToCanvas(asset);
      }
    },
    [addAssetToCanvas],
  );

  return (
    <AssetDialog
      mode="canvas"
      onAddAssetToCanvas={addAssetToCanvas}
      onInsertAssetsToCanvas={insertAssetsToCanvas}
    />
  );
}
