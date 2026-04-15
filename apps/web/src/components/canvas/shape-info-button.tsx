import type { ImageMeta } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useCallback, useEffect, useState } from "react";
import { type TLImageShape, type TLShapeId, type TLVideoShape, useEditor } from "tldraw";
import { InfoPopover } from "./toolbar-info-popover";

type InfoShape = TLImageShape | TLVideoShape;

// Info button anchored to the top-left corner of the currently selected
// image/video shape. Clicking it opens a view-mode info panel that broadcasts
// `infoShapeId` on the AI store; the floating toolbar and action bar watch
// that flag and hide so the info panel owns the screen.
export function ShapeInfoButton() {
  const editor = useEditor();
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const openInfoPanel = useAIStore((s) => s.openInfoPanel);
  const closeInfoPanel = useAIStore((s) => s.closeInfoPanel);

  const [shapeId, setShapeId] = useState<string | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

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

  // When the selected shape changes (including deselect), close any open info
  // panel — otherwise the panel would float over nothing.
  useEffect(() => {
    if (infoShapeId && shapeId !== infoShapeId) {
      closeInfoPanel();
    }
  }, [shapeId, infoShapeId, closeInfoPanel]);

  // Esc closes view mode.
  useEffect(() => {
    if (!infoShapeId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeInfoPanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [infoShapeId, closeInfoPanel]);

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
  const showInfo = infoShapeId === shapeId;

  return (
    <div
      className="pointer-events-auto fixed"
      style={{
        // Anchored to the top-left corner of the shape, offset OUTSIDE the
        // shape so the button doesn't occlude image content.
        left: position.x - 40,
        top: position.y,
        // Low by default; bumped up when the info panel is open so it sits
        // above the canvas chrome (toolbars/action bar are hidden in that mode
        // anyway, but a high z protects against overlap with anything else).
        zIndex: showInfo ? 300 : 40,
      }}
    >
      <InfoPopover
        meta={meta}
        isVideo={isVideo}
        showInfo={showInfo}
        onToggle={() => {
          if (showInfo) closeInfoPanel();
          else openInfoPanel(shape.id);
        }}
        onClose={closeInfoPanel}
        placement="left"
      />
    </div>
  );
}
