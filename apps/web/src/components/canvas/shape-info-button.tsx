import type { ImageMeta } from "@/lib/image-assets";
import { useCallback, useEffect, useRef, useState } from "react";
import { type TLImageShape, type TLShapeId, type TLVideoShape, useEditor } from "tldraw";
import { InfoPopover } from "./toolbar-info-popover";

type InfoShape = TLImageShape | TLVideoShape;

// Info button anchored to the top-left corner of the currently selected
// image/video shape. Hovering it opens the InfoPopover.
export function ShapeInfoButton() {
  const editor = useEditor();
  const [shapeId, setShapeId] = useState<string | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setIsDragging(editor.inputs.isDragging);
    }, 50);
    return () => clearInterval(interval);
  }, [editor]);

  const updatePosition = useCallback(() => {
    const selected = editor.getSelectedShapes();
    const shape = selected[0];
    if (selected.length !== 1 || (shape.type !== "image" && shape.type !== "video")) {
      setShapeId(null);
      setPosition(null);
      setShowInfo(false);
      return;
    }
    setShapeId(shape.id);
    const bounds = editor.getShapePageBounds(shape.id);
    if (!bounds) return;
    const screenPoint = editor.pageToScreen({ x: bounds.x, y: bounds.y });
    setPosition({ x: screenPoint.x, y: screenPoint.y });
  }, [editor]);

  useEffect(() => {
    updatePosition();
    const dispose = editor.store.listen(() => updatePosition());
    return () => dispose();
  }, [editor, updatePosition]);

  const getShape = (): InfoShape | null => {
    if (!shapeId) return null;
    const shape = editor.getShape(shapeId as TLShapeId);
    if (!shape || (shape.type !== "image" && shape.type !== "video")) return null;
    return shape as InfoShape;
  };

  const shape = getShape();
  if (!shape || !position || isDragging) return null;

  const meta = (shape.meta as unknown as ImageMeta) || null;
  // Hide during placeholder states to avoid showing empty info.
  if (meta?.source === "draft" || meta?.source === "generating") return null;

  const isVideo = shape.type === "video";

  return (
    <div
      className="pointer-events-auto fixed"
      style={{
        left: position.x + 8,
        top: position.y + 8,
        // Low z-index so any popover (model select, settings, reference menu
        // — all at z-50 inside their own fixed z-[200] container) covers it.
        // Using inline to bypass any tailwind purge/cache drift during dev.
        zIndex: 40,
      }}
    >
      <InfoPopover
        meta={meta}
        isVideo={isVideo}
        showInfo={showInfo}
        hoverTimerRef={hoverTimerRef}
        onShow={() => setShowInfo(true)}
        onHide={() => setShowInfo(false)}
        placement="left"
      />
    </div>
  );
}
