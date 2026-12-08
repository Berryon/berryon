import type { Editor } from "tldraw";
import { requestCanvasSave } from "./canvas-events";

export interface LayoutBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export type AlignDirection =
  | "left"
  | "center-horizontal"
  | "right"
  | "top"
  | "center-vertical"
  | "bottom";
export type DistributeDirection = "horizontal" | "vertical";
type Position = Pick<LayoutBox, "id" | "x" | "y">;

function offsets(sizes: number[], start: number, gap: number) {
  let cursor = start;
  return sizes.map((size) => {
    const offset = cursor;
    cursor += size + gap;
    return offset;
  });
}

export function computeAutoLayoutGrid(
  boxes: readonly LayoutBox[],
  options: { gap?: number; columns?: number } = {},
): Position[] {
  if (!boxes.length) return [];
  const gap =
    typeof options.gap === "number" && Number.isFinite(options.gap) ? Math.max(0, options.gap) : 32;
  const requestedColumns =
    typeof options.columns === "number" && Number.isFinite(options.columns)
      ? Math.floor(options.columns)
      : Math.ceil(Math.sqrt(boxes.length));
  const columns = Math.min(boxes.length, Math.max(1, requestedColumns));
  const rows: LayoutBox[][] = [];
  let rowBottom = -Infinity;
  for (const box of [...boxes].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (box.y >= rowBottom || !rows.length) {
      rows.push([]);
      rowBottom = box.y + box.h;
    } else rowBottom = Math.min(rowBottom, box.y + box.h);
    rows[rows.length - 1].push(box);
  }
  const ordered = rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
  const widths = Array<number>(columns).fill(0);
  const heights = Array<number>(Math.ceil(ordered.length / columns)).fill(0);
  ordered.forEach((box, i) => {
    const col = i % columns,
      row = Math.floor(i / columns);
    widths[col] = Math.max(widths[col], box.w);
    heights[row] = Math.max(heights[row], box.h);
  });
  const xs = offsets(widths, Math.min(...boxes.map((b) => b.x)), gap);
  const ys = offsets(heights, Math.min(...boxes.map((b) => b.y)), gap);
  return ordered.map(({ id }, i) => ({ id, x: xs[i % columns], y: ys[Math.floor(i / columns)] }));
}

export function computeAlignedPositions(
  boxes: readonly LayoutBox[],
  direction: AlignDirection,
): Position[] {
  if (!boxes.length) return [];
  const horizontal = ["left", "center-horizontal", "right"].includes(direction);
  const axis = horizontal ? "x" : "y",
    size = horizontal ? "w" : "h";
  const min = Math.min(...boxes.map((b) => b[axis])),
    max = Math.max(...boxes.map((b) => b[axis] + b[size]));
  const fraction = direction.startsWith("center")
    ? 0.5
    : direction === "right" || direction === "bottom"
      ? 1
      : 0;
  return boxes.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    [axis]: min + (max - min - b[size]) * fraction,
  }));
}

export function computeDistributedPositions(
  boxes: readonly LayoutBox[],
  direction: DistributeDirection,
): Position[] {
  if (boxes.length < 3) return boxes.map(({ id, x, y }) => ({ id, x, y }));
  const axis = direction === "horizontal" ? "x" : "y",
    size = direction === "horizontal" ? "w" : "h";
  const sorted = [...boxes].sort((a, b) => a[axis] - b[axis]);
  const last = sorted[sorted.length - 1];
  const span = last[axis] + last[size] - sorted[0][axis];
  const sizes = sorted.map((b) => b[size]);
  const gap = (span - sizes.reduce((sum, n) => sum + n, 0)) / (boxes.length - 1);
  const positions = offsets(sizes, sorted[0][axis], gap);
  return sorted.map((b, i) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    [axis]: i === sorted.length - 1 ? last[axis] : positions[i],
  }));
}

function applyPositions(
  editor: Editor,
  compute: (boxes: LayoutBox[]) => Position[],
  minimum: number,
): boolean {
  if (editor.getIsReadonly()) return false;
  const selected = editor.getSelectedShapes();
  const ids = new Set(selected.map((s) => s.id));
  const shapes = selected.filter(
    (s) =>
      !editor.isShapeOrAncestorLocked(s) && !editor.getShapeAncestors(s).some((a) => ids.has(a.id)),
  );
  if (shapes.length < minimum) return false;
  const items = shapes.flatMap((shape) => {
    const b = editor.getShapePageBounds(shape.id);
    return b ? [{ shape, box: { id: shape.id, x: b.x, y: b.y, w: b.w, h: b.h } }] : [];
  });
  if (items.length < minimum) return false;
  const positions = new Map(compute(items.map((item) => item.box)).map((p) => [p.id, p]));
  const updates = items.flatMap(({ shape, box }) => {
    const next = positions.get(shape.id);
    if (!next || (next.x === box.x && next.y === box.y)) return [];
    const before = editor.getPointInParentSpace(shape, box);
    const after = editor.getPointInParentSpace(shape, next);
    return [
      {
        id: shape.id,
        type: shape.type,
        x: shape.x + (after.x - before.x),
        y: shape.y + (after.y - before.y),
      },
    ];
  });
  if (!updates.length) return false;
  editor.markHistoryStoppingPoint();
  editor.updateShapes(updates);
  requestCanvasSave();
  return true;
}

export function applyAutoLayoutToSelectedShapes(editor: Editor, gap?: number) {
  return applyPositions(editor, (boxes) => computeAutoLayoutGrid(boxes, { gap }), 2);
}
export function applyAlignToSelectedShapes(editor: Editor, direction: AlignDirection) {
  return applyPositions(editor, (boxes) => computeAlignedPositions(boxes, direction), 2);
}
export function applyDistributeToSelectedShapes(editor: Editor, direction: DistributeDirection) {
  return applyPositions(editor, (boxes) => computeDistributedPositions(boxes, direction), 3);
}
