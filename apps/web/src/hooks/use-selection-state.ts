import { useCallback, useEffect, useState } from "react";
import { type TLImageShape, type TLVideoShape, useEditor } from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";

export interface SelectedImage {
  id: string;
  src: string;
  meta?: ImageMeta;
}

export interface SelectedVideo {
  id: string;
  src: string;
  width: number;
  height: number;
  duration?: number;
  meta?: ImageMeta;
}

export type SelectionState =
  | { type: "none" }
  | { type: "single-image"; shapeId: string; image: SelectedImage }
  | {
      type: "single-placeholder";
      shapeId: string;
      mediaType: "image" | "video";
      meta?: ImageMeta;
    }
  | { type: "multi-image"; count: number; images: SelectedImage[] }
  | { type: "single-video"; shapeId: string; video: SelectedVideo }
  | { type: "single-storyboard-table"; shapeId: string }
  | { type: "mixed"; count: number };

export interface SelectionBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SelectionScreenPosition {
  centerX: number;
  bottomY: number;
  topY: number;
}

const NONE_SELECTION: SelectionState = { type: "none" };

function sameBounds(a: SelectionBounds | null, b: SelectionBounds | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

function sameScreenPosition(
  a: SelectionScreenPosition | null,
  b: SelectionScreenPosition | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.centerX === b.centerX && a.bottomY === b.bottomY && a.topY === b.topY;
}

function sameSelectionState(a: SelectionState, b: SelectionState): boolean {
  if (a === b) return true;
  if (a.type !== b.type) return false;
  switch (a.type) {
    case "none":
      return true;
    case "single-storyboard-table":
      return b.type === "single-storyboard-table" && a.shapeId === b.shapeId;
    case "mixed":
      return b.type === "mixed" && a.count === b.count;
    case "single-placeholder":
      return (
        b.type === "single-placeholder" &&
        a.shapeId === b.shapeId &&
        a.mediaType === b.mediaType &&
        a.meta === b.meta
      );
    case "single-image":
      return (
        b.type === "single-image" &&
        a.shapeId === b.shapeId &&
        a.image.src === b.image.src &&
        a.image.meta === b.image.meta
      );
    case "single-video":
      return (
        b.type === "single-video" &&
        a.shapeId === b.shapeId &&
        a.video.src === b.video.src &&
        a.video.width === b.video.width &&
        a.video.height === b.video.height &&
        a.video.duration === b.video.duration &&
        a.video.meta === b.video.meta
      );
    case "multi-image":
      if (b.type !== "multi-image" || a.images.length !== b.images.length) return false;
      for (let i = 0; i < a.images.length; i++) {
        if (
          a.images[i].id !== b.images[i].id ||
          a.images[i].src !== b.images[i].src ||
          a.images[i].meta !== b.images[i].meta
        ) {
          return false;
        }
      }
      return true;
  }
}

export function useSelectionState() {
  const editor = useEditor();
  const [selection, setSelection] = useState<SelectionState>(NONE_SELECTION);
  const [boundingBox, setBoundingBox] = useState<SelectionBounds | null>(null);
  const [screenPosition, setScreenPosition] = useState<SelectionScreenPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Track dragging state (only call setIsDragging on actual transitions)
  useEffect(() => {
    let lastDragging = false;
    const interval = setInterval(() => {
      const next = editor.inputs.isDragging;
      if (next !== lastDragging) {
        lastDragging = next;
        setIsDragging(next);
      }
    }, 50);
    return () => clearInterval(interval);
  }, [editor]);

  const computeSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();
    if (selectedShapes.length === 0) {
      return {
        selection: NONE_SELECTION,
        boundingBox: null as SelectionBounds | null,
        screenPosition: null as SelectionScreenPosition | null,
      };
    }

    const placeholderShapes = selectedShapes.filter((shape): shape is TLImageShape => {
      if (shape.type !== "image") return false;
      const meta = shape.meta as ImageMeta | undefined;
      return (
        meta?.source === "draft" || meta?.source === "generating" || meta?.source === "decomposing"
      );
    });

    // Filter for image shapes only, exclude generating placeholders
    const imageShapes = selectedShapes.filter((shape): shape is TLImageShape => {
      if (shape.type !== "image") return false;
      const meta = shape.meta as Record<string, unknown>;
      return meta?.source !== "generating" && meta?.source !== "draft";
    });

    // Build images list
    const images: SelectedImage[] = [];
    for (const shape of imageShapes) {
      const assetId = shape.props.assetId;
      if (assetId) {
        const asset = editor.getAsset(assetId);
        if (asset && asset.type === "image" && asset.props.src) {
          const meta = shape.meta as ImageMeta | undefined;
          images.push({ id: shape.id, src: asset.props.src, meta });
        }
      }
    }

    // Calculate bounding box from ALL selected shapes (not just images)
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const shape of selectedShapes) {
      const bounds = editor.getShapePageBounds(shape.id);
      if (!bounds) continue;
      minX = Math.min(minX, bounds.x);
      minY = Math.min(minY, bounds.y);
      maxX = Math.max(maxX, bounds.x + bounds.w);
      maxY = Math.max(maxY, bounds.y + bounds.h);
    }

    if (minX === Number.POSITIVE_INFINITY) {
      return {
        selection: NONE_SELECTION,
        boundingBox: null as SelectionBounds | null,
        screenPosition: null as SelectionScreenPosition | null,
      };
    }

    const pageBounds: SelectionBounds = {
      x: minX,
      y: minY,
      w: maxX - minX,
      h: maxY - minY,
    };

    // Convert to screen coordinates
    const screenCenter = editor.pageToScreen({ x: minX + (maxX - minX) / 2, y: minY });
    const screenBottom = editor.pageToScreen({ x: minX + (maxX - minX) / 2, y: maxY });
    const screenTop = editor.pageToScreen({ x: minX + (maxX - minX) / 2, y: minY });
    const nextScreenPosition: SelectionScreenPosition = {
      centerX: screenCenter.x,
      bottomY: screenBottom.y,
      topY: screenTop.y,
    };

    // Check for storyboard table selection
    if (selectedShapes.length === 1 && selectedShapes[0].type === STORYBOARD_TABLE_TYPE) {
      return {
        selection: {
          type: "single-storyboard-table" as const,
          shapeId: selectedShapes[0].id,
        },
        boundingBox: pageBounds,
        screenPosition: nextScreenPosition,
      };
    }

    if (selectedShapes.length === 1 && placeholderShapes.length === 1) {
      const placeholder = placeholderShapes[0];
      const meta = placeholder.meta as ImageMeta | undefined;
      return {
        selection: {
          type: "single-placeholder" as const,
          shapeId: placeholder.id,
          mediaType: meta?.mediaType ?? ("image" as const),
          meta,
        },
        boundingBox: pageBounds,
        screenPosition: nextScreenPosition,
      };
    }

    // Determine selection type
    const hasNonImageShapes = selectedShapes.length > imageShapes.length;

    if (hasNonImageShapes) {
      // Check if only a single video shape is selected
      if (selectedShapes.length === 1 && selectedShapes[0].type === "video") {
        const videoShape = selectedShapes[0] as TLVideoShape;
        const assetId = videoShape.props.assetId;
        const asset = assetId ? editor.getAsset(assetId) : null;
        if (asset && asset.type === "video" && asset.props.src) {
          const meta = videoShape.meta as ImageMeta | undefined;
          return {
            selection: {
              type: "single-video" as const,
              shapeId: videoShape.id,
              video: {
                id: videoShape.id,
                src: asset.props.src,
                width: meta?.originalWidth ?? videoShape.props.w,
                height: meta?.originalHeight ?? videoShape.props.h,
                duration: meta?.duration,
                meta,
              },
            },
            boundingBox: pageBounds,
            screenPosition: nextScreenPosition,
          };
        }
        return {
          selection: { type: "mixed" as const, count: selectedShapes.length },
          boundingBox: pageBounds,
          screenPosition: nextScreenPosition,
        };
      }
      return {
        selection: { type: "mixed" as const, count: selectedShapes.length },
        boundingBox: pageBounds,
        screenPosition: nextScreenPosition,
      };
    }
    if (images.length === 1) {
      return {
        selection: { type: "single-image" as const, shapeId: images[0].id, image: images[0] },
        boundingBox: pageBounds,
        screenPosition: nextScreenPosition,
      };
    }
    if (images.length > 1) {
      return {
        selection: { type: "multi-image" as const, count: images.length, images },
        boundingBox: pageBounds,
        screenPosition: nextScreenPosition,
      };
    }
    // Selected shapes exist but no valid images (e.g. all are generating placeholders)
    return {
      selection: NONE_SELECTION,
      boundingBox: null as SelectionBounds | null,
      screenPosition: null as SelectionScreenPosition | null,
    };
  }, [editor]);

  // Listen for selection and store changes with structural equality guards
  useEffect(() => {
    let lastSelection: SelectionState = NONE_SELECTION;
    let lastBounds: SelectionBounds | null = null;
    let lastScreenPos: SelectionScreenPosition | null = null;

    const syncSelection = () => {
      const next = computeSelection();
      if (!sameSelectionState(lastSelection, next.selection)) {
        lastSelection = next.selection;
        setSelection(next.selection);
      }
      if (!sameBounds(lastBounds, next.boundingBox)) {
        lastBounds = next.boundingBox;
        setBoundingBox(next.boundingBox);
      }
      if (!sameScreenPosition(lastScreenPos, next.screenPosition)) {
        lastScreenPos = next.screenPosition;
        setScreenPosition(next.screenPosition);
      }
    };

    syncSelection();
    const dispose = editor.store.listen(syncSelection);
    return () => dispose();
  }, [editor, computeSelection]);

  return { selection, boundingBox, screenPosition, isDragging };
}
