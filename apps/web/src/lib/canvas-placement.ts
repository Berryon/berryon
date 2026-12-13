import type { Editor } from "tldraw";
import { findNonOverlappingPosition } from "./canvas-position";
import { getPlaceholderDimensions } from "./image-assets-helpers";

/**
 * Compute a position for a new shape placed next to an anchor shape,
 * preferring the right side but falling back through bottom/left/top when
 * occupied. Thin wrapper over `findNonOverlappingPosition` with the "anchor
 * is a single shape" ergonomics used by Duplicate, Upscale, and Decompose.
 */
export function placeNextToShape(
  editor: Editor,
  anchorShapeId: string,
  size: { width: number; height: number },
  options?: { gap?: number },
): { x: number; y: number } {
  return findNonOverlappingPosition(editor, [anchorShapeId], size.width, size.height, {
    gap: options?.gap ?? 20,
  });
}

/**
 * Convert a collision-safe top-left placement into the center-y coordinate
 * expected by `createPlaceholderShape`.
 */
export function placePlaceholderNextToShape(
  editor: Editor,
  anchorShapeId: string,
  aspectRatio: string,
  options?: { gap?: number; size?: { width: number; height: number } },
): { x: number; y: number; anchorLeft: true } {
  const size = options?.size ?? getPlaceholderDimensions(aspectRatio);
  const position = placeNextToShape(editor, anchorShapeId, size, options);

  return {
    x: position.x,
    y: position.y + size.height / 2,
    anchorLeft: true,
  };
}
