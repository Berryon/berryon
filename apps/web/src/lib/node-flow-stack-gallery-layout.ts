/**
 * Placement for the expanded stack gallery (matrix OR09).
 *
 * The gallery is a viewport-layer panel anchored to the stack bounds top-left. When the stack sits
 * near the right/bottom edge of the visible canvas the panel would overflow, so this pure helper
 * clamps it into the visible flow-coordinate rectangle (with a small padding). The preferred
 * top-left position is kept whenever it already fits; `clampedX`/`clampedY` report which axis moved.
 */

export interface NodeFlowStackGalleryViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface NodeFlowStackGalleryViewportSize {
  width: number;
  height: number;
}

export interface NodeFlowStackGalleryLayoutInput {
  /** Stack bounds top-left in flow coordinates (the preferred anchor). */
  bounds: { x: number; y: number };
  /** React Flow viewport transform. */
  viewport: NodeFlowStackGalleryViewport;
  /** Canvas element size in CSS pixels. */
  viewportSize: NodeFlowStackGalleryViewportSize;
  /** Rendered gallery size in flow units (CSS height / zoom). */
  gallery: { width: number; height: number };
  /** Clamp padding in flow units (screen px = padding * zoom). */
  padding?: number;
}

export interface NodeFlowStackGalleryLayout {
  x: number;
  y: number;
  clampedX: boolean;
  clampedY: boolean;
}

/** Keep in sync with `.nf-stack-gallery` width in stack-cards.css. */
export const NODE_FLOW_STACK_GALLERY_WIDTH = 320;

/** Keep in sync with `.nf-stack-drop-hint` line-height + padding + border in stack-cards.css. */
export const NODE_FLOW_STACK_DROP_HINT_HEIGHT = 26;

const DEFAULT_PADDING = 16;

export interface NodeFlowVisibleFlowRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Visible canvas rectangle in flow coordinates, or null for an invalid viewport/size. */
export function getNodeFlowVisibleFlowRect(
  viewport: NodeFlowStackGalleryViewport,
  viewportSize: NodeFlowStackGalleryViewportSize,
): NodeFlowVisibleFlowRect | null {
  if (
    ![viewport.x, viewport.y, viewport.zoom].every(Number.isFinite) ||
    viewport.zoom <= 0 ||
    ![viewportSize.width, viewportSize.height].every(Number.isFinite) ||
    viewportSize.width <= 0 ||
    viewportSize.height <= 0
  ) {
    return null;
  }
  return {
    left: -viewport.x / viewport.zoom,
    top: -viewport.y / viewport.zoom,
    right: (viewportSize.width - viewport.x) / viewport.zoom,
    bottom: (viewportSize.height - viewport.y) / viewport.zoom,
  };
}

export function resolveNodeFlowStackGalleryPosition(
  input: NodeFlowStackGalleryLayoutInput,
): NodeFlowStackGalleryLayout {
  const { bounds } = input;
  const fallback = {
    x: finiteOrZero(bounds.x),
    y: finiteOrZero(bounds.y),
    clampedX: false,
    clampedY: false,
  };
  const { viewport, viewportSize, gallery } = input;
  const visible = getNodeFlowVisibleFlowRect(viewport, viewportSize);
  if (
    !visible ||
    ![gallery.width, gallery.height].every(Number.isFinite) ||
    gallery.width <= 0 ||
    gallery.height <= 0 ||
    ![bounds.x, bounds.y].every(Number.isFinite)
  ) {
    return fallback;
  }

  const padding = normalizePadding(input.padding);
  const { left, top, right, bottom } = visible;

  const minX = left + padding;
  const minY = top + padding;
  const maxX = Math.max(minX, right - padding - gallery.width);
  const maxY = Math.max(minY, bottom - padding - gallery.height);

  const x = clamp(bounds.x, minX, maxX);
  const y = clamp(bounds.y, minY, maxY);
  return { x, y, clampedX: x !== bounds.x, clampedY: y !== bounds.y };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizePadding(padding: number | undefined): number {
  if (padding === undefined || !Number.isFinite(padding)) return DEFAULT_PADDING;
  return Math.max(0, padding);
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

export interface NodeFlowStackDropHintPositionInput {
  /** Anchor left edge in flow units (the hint is normally aligned with it). */
  left: number;
  /** Anchor top/bottom edges in flow units (card or gallery). */
  top: number;
  bottom: number;
  /** Rendered hint height in flow units (default 26). */
  hintHeight?: number;
  /** Estimated hint width in flow units; when provided the hint keeps its right edge on-canvas. */
  hintWidth?: number;
  /** Distance from the anchor edge (default 8). */
  gap?: number;
  padding?: number;
  viewport: NodeFlowStackGalleryViewport;
  viewportSize: NodeFlowStackGalleryViewportSize;
}

export interface NodeFlowStackDropHintPosition {
  x: number;
  y: number;
  /** True when the hint was flipped above the anchor to stay visible. */
  above: boolean;
}

/**
 * OR10 drop hint placement: below the card/gallery when the visible canvas has room, otherwise
 * flipped above it, so the feedback text is never clipped by the canvas overflow.
 */
export function resolveNodeFlowStackDropHintPosition(
  input: NodeFlowStackDropHintPositionInput,
): NodeFlowStackDropHintPosition {
  const fallbackBottom = finiteOrZero(input.bottom);
  const fallback = { x: finiteOrZero(input.left), y: fallbackBottom + 8, above: false };
  const { viewport, viewportSize } = input;
  const visible = getNodeFlowVisibleFlowRect(viewport, viewportSize);
  if (!visible || ![input.left, input.top, input.bottom].every(Number.isFinite)) {
    return fallback;
  }
  const padding = normalizePadding(input.padding);
  const hintHeight =
    Number.isFinite(input.hintHeight) && (input.hintHeight ?? 0) > 0
      ? (input.hintHeight as number)
      : NODE_FLOW_STACK_DROP_HINT_HEIGHT;
  const gap = Number.isFinite(input.gap) && (input.gap ?? 0) >= 0 ? (input.gap as number) : 8;
  let y = input.bottom + gap;
  let above = false;
  if (y + hintHeight > visible.bottom - padding) {
    y = input.top - gap - hintHeight;
    above = true;
  }
  const minY = visible.top + padding;
  const maxY = Math.max(minY, visible.bottom - padding - hintHeight);
  const minX = visible.left + padding;
  const hintWidth =
    Number.isFinite(input.hintWidth) && (input.hintWidth ?? 0) > 0
      ? (input.hintWidth as number)
      : 0;
  // A wider hint near the right edge slides left; the left edge never crosses the padding.
  const maxX =
    hintWidth > 0 ? Math.max(minX, visible.right - padding - hintWidth) : Number.POSITIVE_INFINITY;
  return {
    x: clamp(input.left, minX, maxX),
    y: clamp(y, minY, maxY),
    above,
  };
}
