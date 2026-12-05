import { useEffect, useRef } from "react";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import type { ImageMeta } from "@/lib/image-assets";
import {
  createMockupDecal,
  MOCKUP_SHAPE_TYPE,
  parseMockupDecals,
  serializeMockupDecals,
  type TLMockupShape,
} from "@/lib/shapes/mockup/mockup-types";
import { useMockupStore } from "@/stores/use-mockup-store";

const UNREADY_SOURCES = new Set(["uploading", "generating", "decomposing", "draft"]);

/**
 * Watches canvas image drags so dragging ANY image shape over a Mockup shape
 * previews the 3D warped decal in real time at 60fps and snaps it into the Mockup on drop!
 * Hold Alt/Option while dropping to keep the original source image on the canvas.
 */
export function MockupDragDropBridge() {
  const editor = useEditor();
  const activeDragRef = useRef<{
    sourceShapeId: TLShapeId;
    src: string;
    name?: string;
    imgAspect: number;
  } | null>(null);
  const ghostedShapeIdRef = useRef<TLShapeId | null>(null);

  useEffect(() => {
    const setSourceGhost = (shapeId: TLShapeId | null) => {
      if (ghostedShapeIdRef.current && ghostedShapeIdRef.current !== shapeId) {
        const prevEl = document.querySelector<HTMLElement>(
          `[data-shape-id="${CSS.escape(ghostedShapeIdRef.current)}"]`,
        );
        if (prevEl) prevEl.style.opacity = "";
        ghostedShapeIdRef.current = null;
      }
      if (shapeId && ghostedShapeIdRef.current !== shapeId) {
        const nextEl = document.querySelector<HTMLElement>(
          `[data-shape-id="${CSS.escape(shapeId)}"]`,
        );
        if (nextEl) {
          nextEl.style.opacity = "0.16";
          ghostedShapeIdRef.current = shapeId;
        }
      }
    };
    const getSingleDraggedImage = () => {
      const selected = editor.getSelectedShapes();
      if (selected.length !== 1 || selected[0].type !== "image") return null;
      const imageShape = selected[0] as TLImageShape;
      const meta = imageShape.meta as ImageMeta | undefined;
      if (meta?.source && UNREADY_SOURCES.has(meta.source)) return null;
      const asset = imageShape.props.assetId ? editor.getAsset(imageShape.props.assetId) : null;
      const src = asset?.type === "image" ? asset.props.src : null;
      if (!src) return null;
      const imgW = asset?.type === "image" && asset.props.w ? asset.props.w : imageShape.props.w;
      const imgH = asset?.type === "image" && asset.props.h ? asset.props.h : imageShape.props.h;
      return {
        sourceShapeId: imageShape.id,
        src,
        name: meta?.name || meta?.originalFileName?.replace(/\.[a-z0-9]{2,5}$/i, ""),
        imgAspect: imgW / Math.max(imgH, 1),
      };
    };

    const findHoveredMockup = (clientX: number, clientY: number) => {
      const pagePt = editor.screenToPage({ x: clientX, y: clientY });
      const mockups = editor
        .getCurrentPageShapes()
        .filter((s): s is TLMockupShape => s.type === MOCKUP_SHAPE_TYPE);
      // Reverse order so top-most mockup wins
      for (let i = mockups.length - 1; i >= 0; i -= 1) {
        const m = mockups[i];
        const bounds = editor.getShapePageBounds(m.id);
        if (!bounds) continue;
        if (
          pagePt.x >= bounds.x &&
          pagePt.x <= bounds.x + bounds.w &&
          pagePt.y >= bounds.y &&
          pagePt.y <= bounds.y + bounds.h
        ) {
          return {
            mockup: m,
            normX: Math.min(0.95, Math.max(0.05, (pagePt.x - bounds.x) / Math.max(bounds.w, 1))),
            normY: Math.min(0.95, Math.max(0.05, (pagePt.y - bounds.y) / Math.max(bounds.h, 1))),
          };
        }
      }
      return null;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!editor.inputs.isDragging || (event.buttons & 1) === 0) {
        setSourceGhost(null);
        if (activeDragRef.current) {
          activeDragRef.current = null;
          useMockupStore.getState().setDragPreview(null);
        }
        return;
      }

      if (!activeDragRef.current) {
        const candidate = getSingleDraggedImage();
        if (!candidate) return;
        activeDragRef.current = candidate;
      }

      const dragged = activeDragRef.current;
      const hovered = findHoveredMockup(event.clientX, event.clientY);
      if (!hovered) {
        setSourceGhost(null);
        if (useMockupStore.getState().dragPreview) {
          useMockupStore.getState().setDragPreview(null);
        }
        return;
      }

      setSourceGhost(dragged.sourceShapeId);

      const surfaceAspect = hovered.mockup.props.w / Math.max(hovered.mockup.props.h, 1);
      const decalW = 0.36;
      const decalH = Math.min(0.75, Math.max(0.08, (decalW * surfaceAspect) / dragged.imgAspect));

      useMockupStore.getState().setDragPreview({
        mockupShapeId: hovered.mockup.id,
        sourceShapeId: dragged.sourceShapeId,
        decal: {
          ...createMockupDecal({
            src: dragged.src,
            name: dragged.name,
            x: hovered.normX,
            y: hovered.normY,
            w: decalW,
            h: decalH,
          }),
          id: "__drag_preview__",
        },
      });
    };

    const onPointerUp = (event: PointerEvent) => {
      setSourceGhost(null);
      const preview = useMockupStore.getState().dragPreview;
      const dragged = activeDragRef.current;
      activeDragRef.current = null;
      useMockupStore.getState().setDragPreview(null);

      if (!preview || !dragged) return;

      const mockup = editor.getShape(preview.mockupShapeId as TLShapeId) as
        | TLMockupShape
        | undefined;
      if (!mockup || mockup.type !== MOCKUP_SHAPE_TYPE) return;

      const committed = createMockupDecal({
        src: preview.decal.src,
        name: preview.decal.name,
        x: preview.decal.x,
        y: preview.decal.y,
        w: preview.decal.w,
        h: preview.decal.h,
      });
      const existing = parseMockupDecals(mockup.props.decalsJson);

      // Run after tldraw finishes its drag-end transaction on the next microtask
      queueMicrotask(() => {
        editor.run(() => {
          editor.updateShape<TLMockupShape>({
            id: mockup.id,
            type: MOCKUP_SHAPE_TYPE,
            props: {
              decalsJson: serializeMockupDecals([...existing, committed]),
            },
          });
          if (!event.altKey && editor.getShape(dragged.sourceShapeId)) {
            editor.deleteShape(dragged.sourceShapeId);
          }
          editor.select(mockup.id);
        });
        useMockupStore.getState().setSelectedDecalId(committed.id);
        requestCanvasSave();
      });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, true);
    return () => {
      setSourceGhost(null);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp, true);
    };
  }, [editor]);

  return null;
}
