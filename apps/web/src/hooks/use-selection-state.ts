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

export function useSelectionState() {
  const editor = useEditor();
  const [selection, setSelection] = useState<SelectionState>({ type: "none" });
  const [boundingBox, setBoundingBox] = useState<SelectionBounds | null>(null);
  const [screenPosition, setScreenPosition] = useState<SelectionScreenPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Track dragging state
  useEffect(() => {
    const interval = setInterval(() => {
      setIsDragging(editor.inputs.isDragging);
    }, 50);
    return () => clearInterval(interval);
  }, [editor]);

  const updateSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();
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

    // Determine selection state
    if (imageShapes.length === 0 && selectedShapes.length === 0) {
      setSelection({ type: "none" });
      setBoundingBox(null);
      setScreenPosition(null);
      return;
    }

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
      setSelection({ type: "none" });
      setBoundingBox(null);
      setScreenPosition(null);
      return;
    }

    const pageBounds: SelectionBounds = {
      x: minX,
      y: minY,
      w: maxX - minX,
      h: maxY - minY,
    };
    setBoundingBox(pageBounds);

    // Convert to screen coordinates
    const screenCenter = editor.pageToScreen({ x: minX + (maxX - minX) / 2, y: minY });
    const screenBottom = editor.pageToScreen({ x: minX + (maxX - minX) / 2, y: maxY });
    const screenTop = editor.pageToScreen({ x: minX + (maxX - minX) / 2, y: minY });

    setScreenPosition({
      centerX: screenCenter.x,
      bottomY: screenBottom.y,
      topY: screenTop.y,
    });

    // Check for storyboard table selection
    if (selectedShapes.length === 1 && selectedShapes[0].type === STORYBOARD_TABLE_TYPE) {
      setSelection({ type: "single-storyboard-table", shapeId: selectedShapes[0].id });
      return;
    }

    if (selectedShapes.length === 1 && placeholderShapes.length === 1) {
      const placeholder = placeholderShapes[0];
      const meta = placeholder.meta as ImageMeta | undefined;
      setSelection({
        type: "single-placeholder",
        shapeId: placeholder.id,
        mediaType: meta?.mediaType ?? "image",
        meta,
      });
      return;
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
          setSelection({
            type: "single-video",
            shapeId: videoShape.id,
            video: {
              id: videoShape.id,
              src: asset.props.src,
              width: meta?.originalWidth ?? videoShape.props.w,
              height: meta?.originalHeight ?? videoShape.props.h,
              duration: meta?.duration,
              meta,
            },
          });
        } else {
          setSelection({ type: "mixed", count: selectedShapes.length });
        }
      } else {
        setSelection({ type: "mixed", count: selectedShapes.length });
      }
    } else if (images.length === 1) {
      setSelection({ type: "single-image", shapeId: images[0].id, image: images[0] });
    } else if (images.length > 1) {
      setSelection({ type: "multi-image", count: images.length, images });
    } else {
      // Selected shapes exist but no valid images (e.g. all are generating placeholders)
      setSelection({ type: "none" });
      setBoundingBox(null);
      setScreenPosition(null);
    }
  }, [editor]);

  // Listen for selection and store changes
  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  return { selection, boundingBox, screenPosition, isDragging };
}
