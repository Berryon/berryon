import { useSelectionState } from "@/hooks/use-selection-state";
import { useCallback, useState } from "react";
import { type TLShapeId, useEditor } from "tldraw";
import { FloatingActionBar } from "./floating-action-bar";
import { getSelectionKey } from "./floating-action-bar-utils";
import { FloatingToolbar } from "./floating-toolbar";
import { ImageCropOverlay } from "./image-crop-overlay";

interface CropAwareCanvasToolsProps {
  projectId?: string;
}

export function CropAwareCanvasTools({ projectId }: CropAwareCanvasToolsProps) {
  const editor = useEditor();
  const { selection, screenPosition, isDragging } = useSelectionState();
  const selectionKey = getSelectionKey(selection);
  const [cropMode, setCropMode] = useState<{
    shapeId: TLShapeId;
    restoreBounds: { x: number; y: number; w: number; h: number };
  } | null>(null);

  const startImageCrop = useCallback(
    (shapeId: TLShapeId) => {
      const bounds = editor.getShapePageBounds(shapeId);
      if (!bounds) return;
      const viewport = editor.getViewportPageBounds();
      setCropMode({
        shapeId,
        restoreBounds: { x: viewport.x, y: viewport.y, w: viewport.w, h: viewport.h },
      });
      editor.select(shapeId);
      const margin = Math.max(bounds.w, bounds.h) * 0.16;
      editor.zoomToBounds(
        {
          x: bounds.x - margin,
          y: bounds.y - margin,
          w: bounds.w + margin * 2,
          h: bounds.h + margin * 2,
        },
        { animation: { duration: 220 } },
      );
    },
    [editor],
  );

  const closeImageCrop = useCallback(
    (options?: { restoreView?: boolean }) => {
      if (options?.restoreView && cropMode) {
        editor.zoomToBounds(cropMode.restoreBounds, { animation: { duration: 180 } });
      }
      setCropMode(null);
    },
    [cropMode, editor],
  );

  return (
    <>
      {!cropMode && <FloatingToolbar onStartCrop={startImageCrop} />}
      {!cropMode && (
        <FloatingActionBar
          key={selectionKey}
          selection={selection}
          screenPosition={screenPosition}
          isDragging={isDragging}
        />
      )}
      {projectId && cropMode ? (
        <ImageCropOverlay
          projectId={projectId}
          shapeId={cropMode.shapeId}
          onClose={closeImageCrop}
        />
      ) : null}
    </>
  );
}
