import type { AgentContextInput } from "@repo/shared";

type CanvasShape = AgentContextInput["shapes"][number];

export function resolveRelativeMoveInput(
  input: Record<string, unknown>,
  shapes: readonly CanvasShape[] | undefined,
): Record<string, unknown> | undefined {
  const relative = input.relative;
  if (!isRecord(relative)) return input;
  if (typeof input.shapeId !== "string" || !shapes?.length) return undefined;

  const shape = findShape(shapes, input.shapeId);
  const referenceIds = relative.referenceShapeIds;
  if (!shape || !Array.isArray(referenceIds) || referenceIds.some((id) => typeof id !== "string")) {
    return undefined;
  }
  const references = referenceIds.map((id) => findShape(shapes, id));
  if (references.some((reference) => !reference)) return undefined;

  const bounds = getCommonBounds(references as CanvasShape[]);
  const side = relative.side;
  const align = relative.align;
  const gap = relative.gap;
  if (
    !bounds ||
    !["above", "below", "left", "right"].includes(String(side)) ||
    !["start", "center", "end"].includes(String(align)) ||
    typeof gap !== "number"
  ) {
    return undefined;
  }

  const vertical = side === "above" || side === "below";
  const x = vertical
    ? alignAxis(bounds.minX, bounds.maxX, shape.w, String(align))
    : side === "left"
      ? bounds.minX - shape.w - gap
      : bounds.maxX + gap;
  const y = vertical
    ? side === "above"
      ? bounds.minY - shape.h - gap
      : bounds.maxY + gap
    : alignAxis(bounds.minY, bounds.maxY, shape.h, String(align));

  return { shapeId: input.shapeId, x, y };
}

// Delivery frames have stable frame/slot IDs. The canvas serializes and applies child
// coordinates relative to the parent, including when the frame is away from the page origin.
export function exceedsDeliveryFrame(
  toolName: string,
  input: Record<string, unknown>,
  shapes: readonly CanvasShape[] = [],
) {
  let positions: unknown[] = [];
  if (toolName === "move_shape") positions = [input];
  if (toolName === "arrange_shapes" && Array.isArray(input.positions)) positions = input.positions;
  const proposed = new Map<string, Record<string, unknown>>();
  for (const position of positions) {
    if (isRecord(position) && typeof position.shapeId === "string") {
      proposed.set(position.shapeId.replace(/^shape:/, ""), position);
    }
  }
  if (![...proposed.keys()].some((id) => id.startsWith("delivery/"))) return false;
  const byId = new Map(shapes.map((shape) => [shape.id.replace(/^shape:/, ""), shape]));
  for (const [id, child] of byId) {
    const match = /^(delivery\/[^/]+)\/[^/]+$/.exec(id);
    if (!match) continue;
    const frameId = match[1]!;
    const frame = byId.get(frameId);
    const resize = proposed.get(frameId);
    const move = proposed.get(id);
    if (frame?.type !== "frame" || (!move && resize?.w === undefined)) continue;
    const x = Number(move?.x ?? child.x),
      y = Number(move?.y ?? child.y);
    const right = x + Number(move?.w ?? child.w),
      bottom = y + Number(move?.h ?? child.h);
    if (
      x < 0 ||
      y < 0 ||
      right > Number(resize?.w ?? frame.w) ||
      bottom > Number(resize?.h ?? frame.h)
    )
      return true;
  }
  return false;
}

function findShape(shapes: readonly CanvasShape[], shapeId: string): CanvasShape | undefined {
  const normalized = shapeId.startsWith("shape:") ? shapeId : `shape:${shapeId}`;
  return shapes.find((shape) => {
    const id = shape.id.startsWith("shape:") ? shape.id : `shape:${shape.id}`;
    return id === normalized;
  });
}

function getCommonBounds(shapes: readonly CanvasShape[]) {
  if (shapes.length === 0) return undefined;
  return {
    minX: Math.min(...shapes.map((shape) => shape.x)),
    minY: Math.min(...shapes.map((shape) => shape.y)),
    maxX: Math.max(...shapes.map((shape) => shape.x + shape.w)),
    maxY: Math.max(...shapes.map((shape) => shape.y + shape.h)),
  };
}

function alignAxis(min: number, max: number, size: number, align: string): number {
  if (align === "start") return min;
  if (align === "end") return max - size;
  return (min + max - size) / 2;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
