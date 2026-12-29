import {
  getImageToolbarPosition,
  MEDIA_LABEL_HEIGHT,
} from "@/components/canvas/image-toolbar-position";

export interface LayoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type ComposerSide = "below" | "right" | "left" | "above";
type Alignment = "center" | "start" | "end";

export interface ComposerPlacement {
  side: ComposerSide;
  alignment: Alignment;
  x: number;
  y: number;
  width: number;
}

export const COMPOSER_WIDTH = 620;
export const COMPOSER_NARROW_WIDTH = 460;
const NODE_GAP = 16;
const PORT_GAP = 32;
const EDGE_GAP = 8;
const NARROW_EXTRA_HEIGHT = 44;

const SIDE_COST: Record<ComposerSide, number> = { below: 0, right: 0.05, left: 0.08, above: 0.1 };

export function insetArea(pane: LayoutRect, insets: CanvasInsets): LayoutRect {
  return {
    x: pane.x + insets.left,
    y: pane.y + insets.top,
    w: Math.max(0, pane.w - insets.left - insets.right),
    h: Math.max(0, pane.h - insets.top - insets.bottom),
  };
}

function overlapArea(a: LayoutRect, b: LayoutRect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export function isInView(node: LayoutRect, area: LayoutRect): boolean {
  return overlapArea(node, area) > 0;
}

export function placeToolbar(
  node: LayoutRect,
  toolbar: { w: number; h: number },
  area: LayoutRect,
  labelHeight = MEDIA_LABEL_HEIGHT,
): LayoutRect | null {
  const position = getImageToolbarPosition(
    { left: node.x, top: node.y, right: node.x + node.w, bottom: node.y + node.h },
    area,
    { width: toolbar.w, height: toolbar.h },
    area.y,
    labelHeight,
  );
  return position && { x: position.x - toolbar.w / 2, y: position.y, ...toolbar };
}

export interface ComposerPlacementInput {
  node: LayoutRect;
  labelHeight?: number;
  toolbar: LayoutRect | null;
  area: LayoutRect;
  composer: { w: number; h: number };
  neighbours: readonly LayoutRect[];
  chrome?: readonly LayoutRect[];
  current?: Pick<ComposerPlacement, "side" | "alignment" | "width"> | null;
}

function align(start: number, size: number, own: number, alignment: Alignment): number {
  if (alignment === "start") return start;
  if (alignment === "end") return start + size - own;
  return start + (size - own) / 2;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function placeComposer({
  node,
  labelHeight = MEDIA_LABEL_HEIGHT,
  toolbar,
  area,
  composer,
  neighbours,
  chrome = [],
  current,
}: ComposerPlacementInput): ComposerPlacement | null {
  const bounds = {
    x: area.x + EDGE_GAP,
    y: area.y + EDGE_GAP,
    w: area.w - EDGE_GAP * 2,
    h: area.h - EDGE_GAP * 2,
  };
  if (bounds.w <= 0 || bounds.h <= 0) return null;
  const titled = { ...node, y: node.y - labelHeight, h: node.h + labelHeight };
  const obstacles = toolbar ? [titled, toolbar] : [titled];
  const widest = Math.min(COMPOSER_WIDTH, bounds.w);
  const widths = widest > COMPOSER_NARROW_WIDTH ? [widest, COMPOSER_NARROW_WIDTH] : [widest];

  let best: { placement: ComposerPlacement; cost: number } | null = null;
  for (const width of widths) {
    const measuredNarrow = composer.w <= COMPOSER_NARROW_WIDTH;
    const extra = width < widest && !measuredNarrow ? NARROW_EXTRA_HEIGHT : 0;
    const height = composer.h + extra;
    if (height > bounds.h) continue;
    for (const side of ["below", "right", "left", "above"] as const) {
      for (const alignment of ["center", "start", "end"] as const) {
        const vertical = side === "below" || side === "above";
        let x: number;
        let y: number;
        if (vertical) {
          x = clamp(align(node.x, node.w, width, alignment), bounds.x, bounds.x + bounds.w - width);
          const bottoms = obstacles.map((item) => item.y + item.h);
          const tops = obstacles.map((item) => item.y);
          y =
            side === "below"
              ? Math.max(...bottoms) + NODE_GAP
              : Math.min(...tops) - NODE_GAP - height;
        } else {
          x = side === "right" ? node.x + node.w + PORT_GAP : node.x - PORT_GAP - width;
          y = clamp(
            align(node.y, node.h, height, alignment),
            bounds.y,
            bounds.y + bounds.h - height,
          );
        }
        let rect = { x, y, w: width, h: height };
        if (!vertical && toolbar && overlapArea(rect, toolbar) > 0) {
          y = toolbar.y < node.y ? toolbar.y + toolbar.h + EDGE_GAP : toolbar.y - EDGE_GAP - height;
          rect = { ...rect, y };
        }
        const blocking = chrome.find((item) => overlapArea(rect, item) > 0);
        if (blocking && vertical) {
          const before = blocking.x - EDGE_GAP - width;
          x = before >= bounds.x ? before : blocking.x + blocking.w + EDGE_GAP;
          rect = { ...rect, x };
        } else if (blocking) {
          y = blocking.y - EDGE_GAP - height;
          rect = { ...rect, y };
        }
        const inside =
          rect.x >= bounds.x &&
          rect.y >= bounds.y &&
          rect.x + width <= bounds.x + bounds.w &&
          rect.y + height <= bounds.y + bounds.h;
        if (!inside || [...obstacles, ...chrome].some((item) => overlapArea(rect, item) > 0))
          continue;
        const placement = { side, alignment, x, y, width };
        if (current?.side === side && current.alignment === alignment && current.width === width)
          return placement;
        const covered = neighbours.reduce((sum, item) => sum + overlapArea(rect, item), 0);
        const cost =
          covered / (width * height) +
          SIDE_COST[side] +
          (alignment === "center" ? 0 : 0.02) +
          (width < widest ? 0.12 : 0);
        if (!best || cost < best.cost) best = { placement, cost };
      }
    }
  }
  return best?.placement ?? null;
}

export function viewportWithRoom(
  node: { x: number; y: number; width: number; height: number },
  area: LayoutRect,
  composer: { w: number; h: number },
  toolbarHeight: number,
  zoom: number,
): { x: number; y: number; zoom: number } {
  const above = MEDIA_LABEL_HEIGHT + 12 + toolbarHeight;
  const below = NODE_GAP + composer.h;
  const free = area.h - EDGE_GAP * 4 - above - below;
  const nextZoom = Math.min(
    zoom,
    Math.max(0.1, free / node.height),
    Math.max(0.1, (area.w - EDGE_GAP * 2) / node.width),
  );
  const height = node.height * nextZoom;
  const top = area.y + (area.h - (above + height + below)) / 2 + above;
  return {
    zoom: nextZoom,
    x: area.x + (area.w - node.width * nextZoom) / 2 - node.x * nextZoom,
    y: top - node.y * nextZoom,
  };
}
