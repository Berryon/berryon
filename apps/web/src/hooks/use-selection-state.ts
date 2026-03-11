import type { ImageMeta } from "@/lib/image-assets";
import { STORYBOARD_CARD_TYPE } from "@/lib/shapes/storyboard-card/storyboard-card-types";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useCallback, useEffect, useState } from "react";
import { type TLImageShape, useEditor } from "tldraw";

export interface SelectedImage {
  id: string;
  src: string;
  meta?: ImageMeta;
}

export interface StoryboardSelectionStats {
  total: number;
  idle: number;
  queued: number;
  generating: number;
  done: number;
  error: number;
}

export type SelectionState =
  | { type: "none" }
  | { type: "single-image"; shapeId: string; image: SelectedImage }
  | { type: "multi-image"; count: number; images: SelectedImage[] }
  | { type: "single-video"; shapeId: string }
  | { type: "single-character-card"; shapeId: string }
  | { type: "single-storyboard-card"; shapeId: string }
  | { type: "multi-storyboard-card"; shapeIds: string[]; stats: StoryboardSelectionStats }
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

    // Filter for image shapes only, exclude generating placeholders
    const imageShapes = selectedShapes.filter((shape): shape is TLImageShape => {
      if (shape.type !== "image") return false;
      const meta = shape.meta as Record<string, unknown>;
      return meta?.source !== "generating";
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

    // Check for storyboard card selection (before other type checks)
    const storyboardCards = selectedShapes.filter((s) => s.type === STORYBOARD_CARD_TYPE);

    if (storyboardCards.length === selectedShapes.length && storyboardCards.length > 0) {
      if (storyboardCards.length === 1) {
        setSelection({ type: "single-storyboard-card", shapeId: storyboardCards[0].id });
      } else {
        const stats: StoryboardSelectionStats = {
          total: 0,
          idle: 0,
          queued: 0,
          generating: 0,
          done: 0,
          error: 0,
        };
        const validStatuses = new Set<keyof Omit<StoryboardSelectionStats, "total">>([
          "idle",
          "queued",
          "generating",
          "done",
          "error",
        ]);
        for (const card of storyboardCards) {
          stats.total++;
          const status = (card.props as { status?: string }).status ?? "idle";
          if (validStatuses.has(status as keyof Omit<StoryboardSelectionStats, "total">))
            stats[status as keyof Omit<StoryboardSelectionStats, "total">]++;
        }
        setSelection({
          type: "multi-storyboard-card",
          shapeIds: storyboardCards.map((s) => s.id),
          stats,
        });
      }
      return;
    }

    // Determine selection type
    const hasNonImageShapes = selectedShapes.length > imageShapes.length;

    if (hasNonImageShapes) {
      // Check if only a single video or character-card shape is selected
      if (selectedShapes.length === 1 && selectedShapes[0].type === "video") {
        setSelection({ type: "single-video", shapeId: selectedShapes[0].id });
      } else if (selectedShapes.length === 1 && selectedShapes[0].type === "character-card") {
        setSelection({ type: "single-character-card", shapeId: selectedShapes[0].id });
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
