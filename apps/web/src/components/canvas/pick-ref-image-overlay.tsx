import { XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  STORYBOARD_TABLE_TYPE,
  type TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { isSketchBoard } from "@/lib/sketch-board";
import { useAIStore } from "@/stores/use-ai-store";
import { getCanvasReferenceImage } from "./chat-composer-references";

export function PickRefImageOverlay() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const pickRefImageMode = useAIStore((s) => s.pickRefImageMode);
  const pickTargetTableId = useAIStore((s) => s.pickTargetTableId);
  const pickRefImageTarget = useAIStore((s) => s.pickRefImageTarget);
  const onPickRefForGeneration = useAIStore((s) => s.onPickRefForGeneration);
  const exitPickRefImageMode = useAIStore((s) => s.exitPickRefImageMode);

  // Exit pick mode on Escape
  useEffect(() => {
    if (!pickRefImageMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") exitPickRefImageMode();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pickRefImageMode, exitPickRefImageMode]);

  // Auto-exit if target table is deleted (storyboard mode only)
  useEffect(() => {
    if (!pickRefImageMode || !pickTargetTableId) return;
    const unsubscribe = editor.store.listen(() => {
      const shape = editor.getShape(pickTargetTableId as TLShapeId);
      if (!shape) exitPickRefImageMode();
    });
    return () => unsubscribe();
  }, [editor, pickRefImageMode, pickTargetTableId, exitPickRefImageMode]);

  const handleOverlayClick = useCallback(
    (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();

      // Find image shape under cursor
      const point = editor.screenToPage({ x: e.clientX, y: e.clientY });
      const shapeAtPoint = editor.getShapeAtPoint(point, {
        hitInside: true,
        filter: (shape) =>
          shape.type === "image" || (pickRefImageTarget === "composer" && isSketchBoard(shape)),
      });

      if (!shapeAtPoint) return;
      if (pickRefImageTarget === "composer" && onPickRefForGeneration) {
        const reference = getCanvasReferenceImage(editor, shapeAtPoint.id);
        if (!reference) return;
        onPickRefForGeneration(shapeAtPoint.id, reference.src);
        exitPickRefImageMode();
        return;
      }
      if (shapeAtPoint.type !== "image") return;

      // Handle generation bar pick mode
      if (pickRefImageTarget === "generation" && onPickRefForGeneration) {
        const assetId = (shapeAtPoint.props as { assetId?: string }).assetId;
        if (!assetId) return;
        const asset = editor.getAsset(assetId as any);
        if (!asset || !asset.props.src) return;
        onPickRefForGeneration(shapeAtPoint.id, asset.props.src as string);
        exitPickRefImageMode();
        return;
      }

      // Handle storyboard table pick mode
      if (!pickTargetTableId) return;
      const table = editor.getShape(pickTargetTableId as TLShapeId) as
        | TLStoryboardTableShape
        | undefined;
      if (!table) return;

      const currentIds: string[] = table.props.refImageIds ?? [];
      const imageId = shapeAtPoint.id as string;
      const exists = currentIds.includes(imageId);
      const updatedIds = exists
        ? currentIds.filter((id) => id !== imageId)
        : [...currentIds, imageId];

      editor.updateShape<TLStoryboardTableShape>({
        id: table.id,
        type: STORYBOARD_TABLE_TYPE,
        props: { refImageIds: updatedIds },
      });
      requestCanvasSave();
    },
    [editor, pickTargetTableId, pickRefImageTarget, onPickRefForGeneration, exitPickRefImageMode],
  );

  if (!pickRefImageMode) return null;

  return (
    <>
      {/* Semi-transparent overlay */}
      <div
        className="pointer-events-auto fixed inset-0 z-150 cursor-crosshair bg-black/35"
        onPointerDown={handleOverlayClick}
      />

      {/* Instruction bar */}
      <div className="pointer-events-auto fixed left-1/2 top-4 z-200 flex -translate-x-1/2 items-center gap-4 rounded-full border border-border/80 bg-popover/75 backdrop-blur-md px-4 py-2.5">
        <span className="text-sm text-muted-foreground">
          {t(
            pickRefImageTarget === "composer"
              ? "sketchBoard.pickReference"
              : "pickReference.instruction",
          )}
        </span>
        <button
          type="button"
          onClick={exitPickRefImageMode}
          className="flex items-center gap-1.5 rounded-full bg-muted/65 px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
        >
          <XIcon className="h-4 w-4" />
          {t("pickReference.cancel")}
        </button>
      </div>
    </>
  );
}
