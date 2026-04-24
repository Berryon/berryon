import type { Editor } from "tldraw";
import { findNonOverlappingPosition } from "./canvas-position";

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
