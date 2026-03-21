import { requestCanvasSave } from "@/lib/canvas-events";
import {
  STORYBOARD_TABLE_TYPE,
  type TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";
import { XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor } from "tldraw";

export function PickRefImageOverlay() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { pickRefImageMode, pickTargetTableId, exitPickRefImageMode } = useAIStore();

  // Exit pick mode on Escape
  useEffect(() => {
    if (!pickRefImageMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") exitPickRefImageMode();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pickRefImageMode, exitPickRefImageMode]);

  // Auto-exit if target table is deleted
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
      if (!pickTargetTableId) return;
      e.stopPropagation();
      e.preventDefault();

      // Find image shape under cursor
      const point = editor.screenToPage({ x: e.clientX, y: e.clientY });
      const shapeAtPoint = editor.getShapeAtPoint(point, {
        hitInside: true,
        filter: (shape) => shape.type === "image",
      });

      if (!shapeAtPoint || shapeAtPoint.type !== "image") return;

      // Toggle this image ID in the target table's refImageIds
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
    [editor, pickTargetTableId],
  );

  if (!pickRefImageMode) return null;

  return (
    <>
      {/* Semi-transparent overlay */}
      <div
        className="pointer-events-auto fixed inset-0 z-[150] cursor-crosshair bg-black/36"
        onPointerDown={handleOverlayClick}
      />

      {/* Instruction bar */}
      <div className="pointer-events-auto fixed left-1/2 top-4 z-[200] flex -translate-x-1/2 items-center gap-4 rounded-full border border-white/8 bg-[rgba(28,28,30,0.94)] px-4 py-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
        <span className="text-sm text-muted-foreground">{t("pickReference.instruction")}</span>
        <button
          type="button"
          onClick={exitPickRefImageMode}
          className="flex items-center gap-1.5 rounded-full bg-[rgba(45,45,49,0.88)] px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-[#3f3f46]"
        >
          <XIcon className="h-4 w-4" />
          {t("pickReference.cancel")}
        </button>
      </div>
    </>
  );
}
