import { NODE_FLOW_DOCK_MIN_WIDTH } from "./chrome-insets";

export interface SavedView {
  x: number;
  y: number;
  zoom: number;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const WIDTHS_KEY = "berryon:flow-view-widths";
const MAX_REMEMBERED = 30;

const signature = (view: SavedView) =>
  `${Math.round(view.x)}:${Math.round(view.y)}:${view.zoom.toFixed(3)}`;

type RememberedWidth = [projectId: string, view: string, width: number];

function readWidths(): RememberedWidth[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(WIDTHS_KEY) ?? "[]");
    return Array.isArray(stored)
      ? stored.filter((entry): entry is RememberedWidth => Array.isArray(entry))
      : [];
  } catch {
    return [];
  }
}

export function rememberViewWidth(projectId: string, view: SavedView, width: number) {
  const others = readWidths().filter(([id]) => id !== projectId);
  const next = [[projectId, signature(view), width], ...others].slice(0, MAX_REMEMBERED);
  try {
    localStorage.setItem(WIDTHS_KEY, JSON.stringify(next));
  } catch {
    return;
  }
}

export function recallViewWidth(projectId: string, view: SavedView): number | null {
  const entry = readWidths().find(([id]) => id === projectId);
  return entry && entry[1] === signature(view) && Number.isFinite(entry[2]) ? entry[2] : null;
}

function screenRect(node: Rect, view: SavedView) {
  const left = node.x * view.zoom + view.x;
  const top = node.y * view.zoom + view.y;
  return {
    left,
    top,
    right: left + node.width * view.zoom,
    bottom: top + node.height * view.zoom,
  };
}

export function shouldRefitSavedView({
  nodes,
  view,
  window,
  savedWidth,
  stageWidth,
}: {
  nodes: readonly Rect[];
  view: SavedView;
  window: { width: number; height: number };
  savedWidth: number | null;
  stageWidth: number;
}) {
  if (nodes.length === 0) return false;
  if (window.width < NODE_FLOW_DOCK_MIN_WIDTH) return true;
  const shownWidth = Math.min(savedWidth ?? window.width, window.width);
  let anyInSight = false;
  for (const node of nodes) {
    const rect = screenRect(node, view);
    const inRows = rect.top >= 0 && rect.bottom <= window.height;
    if (inRows && rect.left >= 0 && rect.right <= shownWidth && rect.right > stageWidth)
      return true;
    anyInSight ||=
      rect.right > 0 && rect.left < stageWidth && rect.bottom > 0 && rect.top < window.height;
  }
  return !anyInSight;
}
