import type { Editor, TLShapeId } from "tldraw";

// Bounding box type
interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Check if two bounding boxes overlap (with optional minimum gap between them)
const boxesOverlap = (a: BoundingBox, b: BoundingBox, gap = 0): boolean => {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
};

// Check if a box overlaps with any existing boxes
const overlapsAny = (box: BoundingBox, existingBoxes: BoundingBox[], gap: number): boolean => {
  return existingBoxes.some((existing) => boxesOverlap(box, existing, gap));
};

// 8 directions: cardinals first (preserves legacy preference), then diagonals
type Direction =
  | "right"
  | "bottom"
  | "left"
  | "top"
  | "bottomRight"
  | "bottomLeft"
  | "topLeft"
  | "topRight";

const SEARCH_DIRECTIONS: Direction[] = [
  "right",
  "bottom",
  "left",
  "top",
  "bottomRight",
  "bottomLeft",
  "topLeft",
  "topRight",
];

// Compute candidate top-left position for a given direction and radius multiplier.
// The offset along each axis must at least clear the anchor's own size so the
// candidate doesn't inadvertently overlap the anchor (especially relevant for
// zero-size anchors where we want the candidate separated by its own width/height).
const getCandidatePosition = (
  anchorBox: BoundingBox,
  newWidth: number,
  newHeight: number,
  direction: Direction,
  multiplier: number,
  pageGap: number,
): { x: number; y: number } => {
  const anchorCx = anchorBox.x + anchorBox.width / 2;
  const anchorCy = anchorBox.y + anchorBox.height / 2;
  const xOffset = Math.max(anchorBox.width, newWidth) + pageGap * multiplier;
  const yOffset = Math.max(anchorBox.height, newHeight) + pageGap * multiplier;

  switch (direction) {
    case "right":
      return { x: anchorCx + xOffset - newWidth / 2, y: anchorCy - newHeight / 2 };
    case "bottom":
      return { x: anchorCx - newWidth / 2, y: anchorCy + yOffset - newHeight / 2 };
    case "left":
      return { x: anchorCx - xOffset - newWidth / 2, y: anchorCy - newHeight / 2 };
    case "top":
      return { x: anchorCx - newWidth / 2, y: anchorCy - yOffset - newHeight / 2 };
    case "bottomRight":
      return { x: anchorCx + xOffset - newWidth / 2, y: anchorCy + yOffset - newHeight / 2 };
    case "bottomLeft":
      return { x: anchorCx - xOffset - newWidth / 2, y: anchorCy + yOffset - newHeight / 2 };
    case "topLeft":
      return { x: anchorCx - xOffset - newWidth / 2, y: anchorCy - yOffset - newHeight / 2 };
    case "topRight":
      return { x: anchorCx + xOffset - newWidth / 2, y: anchorCy - yOffset - newHeight / 2 };
  }
};

// Find a non-overlapping position for a new shape on the current page.
//
// Strategy:
// 1. Convert the screen-pixel `gap` option to page units via current zoom, so
//    spacing stays visually consistent across zoom levels.
// 2. Only consider existing shapes that intersect the current viewport.
//    Distant shapes don't matter; ignoring them makes both the math and the
//    performance sensible on large canvases.
// 3. If no anchor is given, use the viewport center as a zero-size anchor and
//    first try the plain centered candidate — this matches the intuitive
//    "drop in the middle" behavior.
// 4. Otherwise, spiral-search from the anchor: 4 cardinals at radius 1, then
//    4 diagonals at radius 1, then radius 2, etc., up to radius 5.
// 5. If the spiral fails (canvas is saturated near the anchor), fall back to
//    placing just past the rightmost existing shape, with a safety loop that
//    checks for overlap and walks right if necessary.
export const findNonOverlappingPosition = (
  editor: Editor,
  anchorShapeIds: string[],
  newWidth: number,
  newHeight: number,
  options?: { gap?: number; excludeShapeIds?: string[]; allPageShapes?: boolean },
): { x: number; y: number } => {
  const screenGap = options?.gap ?? 30;
  const zoom = editor.getZoomLevel();
  // Convert the requested screen-pixel gap into page units so that visual
  // spacing is preserved across zoom levels.
  const pageGap = screenGap / zoom;

  const excludeIds = new Set(options?.excludeShapeIds ?? []);

  // Viewport box in page coordinates (used both as a culling window and as
  // the fallback virtual anchor).
  const vp = editor.getViewportPageBounds();
  const viewportBox: BoundingBox = { x: vp.x, y: vp.y, width: vp.w, height: vp.h };

  // Small inserts use nearby bounds. A large board can extend well beyond the viewport.
  const existingBoxes: BoundingBox[] = editor
    .getCurrentPageShapes()
    .filter((shape) => !excludeIds.has(shape.id) && !anchorShapeIds.includes(shape.id))
    .map((shape) => {
      const bounds = editor.getShapePageBounds(shape.id);
      if (!bounds) return null;
      return { x: bounds.x, y: bounds.y, width: bounds.w, height: bounds.h };
    })
    .filter(
      (box): box is BoundingBox =>
        box !== null && (options?.allPageShapes === true || boxesOverlap(box, viewportBox, 0)),
    );

  // Compute the anchor box. Real anchors combine the bounds of every anchor
  // shape id; if no anchor is provided, we use a zero-size anchor centered in
  // the viewport.
  let anchorBox: BoundingBox | null = null;
  for (const shapeId of anchorShapeIds) {
    const bounds = editor.getShapePageBounds(shapeId as TLShapeId);
    if (!bounds) continue;

    if (!anchorBox) {
      anchorBox = { x: bounds.x, y: bounds.y, width: bounds.w, height: bounds.h };
    } else {
      const minX = Math.min(anchorBox.x, bounds.x);
      const minY = Math.min(anchorBox.y, bounds.y);
      const maxX = Math.max(anchorBox.x + anchorBox.width, bounds.x + bounds.w);
      const maxY = Math.max(anchorBox.y + anchorBox.height, bounds.y + bounds.h);
      anchorBox = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }
  }

  const hasRealAnchor = anchorBox !== null;
  if (!anchorBox) {
    const centerX = viewportBox.x + viewportBox.width / 2;
    const centerY = viewportBox.y + viewportBox.height / 2;
    anchorBox = { x: centerX, y: centerY, width: 0, height: 0 };
  }

  // When there's no real anchor, try the plain centered slot first.
  if (!hasRealAnchor) {
    const centeredCandidate: BoundingBox = {
      x: anchorBox.x - newWidth / 2,
      y: anchorBox.y - newHeight / 2,
      width: newWidth,
      height: newHeight,
    };
    if (!overlapsAny(centeredCandidate, existingBoxes, pageGap)) {
      return { x: centeredCandidate.x, y: centeredCandidate.y };
    }
  }

  // Spiral search: 5 radii × 8 directions. Use pageGap (not multiplier-scaled)
  // for the overlap check — that's the minimum visual separation we require
  // between any two shapes, not the search step.
  const MAX_RADIUS = 5;
  for (let multiplier = 1; multiplier <= MAX_RADIUS; multiplier++) {
    for (const direction of SEARCH_DIRECTIONS) {
      const candidate = getCandidatePosition(
        anchorBox,
        newWidth,
        newHeight,
        direction,
        multiplier,
        pageGap,
      );
      const candidateBox: BoundingBox = {
        x: candidate.x,
        y: candidate.y,
        width: newWidth,
        height: newHeight,
      };
      if (!overlapsAny(candidateBox, existingBoxes, pageGap)) {
        return candidate;
      }
    }
  }

  // Checked fallback: jump past the rightmost existing shape, then walk right
  // if that position still overlaps something. Bounded by SAFETY_STEPS so we
  // never loop indefinitely.
  const rightmost = existingBoxes.reduce(
    (max, b) => Math.max(max, b.x + b.width),
    anchorBox.x + anchorBox.width,
  );
  let fallbackX = rightmost + pageGap;
  const fallbackY = anchorBox.y + anchorBox.height / 2 - newHeight / 2;

  const SAFETY_STEPS = 20;
  for (let i = 0; i < SAFETY_STEPS; i++) {
    const candidate: BoundingBox = {
      x: fallbackX,
      y: fallbackY,
      width: newWidth,
      height: newHeight,
    };
    if (!overlapsAny(candidate, existingBoxes, pageGap)) {
      return { x: fallbackX, y: fallbackY };
    }
    fallbackX += newWidth + pageGap;
  }

  // Pathological saturation: return the last attempted position even if it
  // overlaps. In practice this is unreachable — SAFETY_STEPS * (newWidth+gap)
  // will have walked far past any reasonable shape cluster.
  return { x: fallbackX, y: fallbackY };
};
