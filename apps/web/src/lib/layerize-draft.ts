import { type EditableLayer, editableLayerSchema } from "@repo/shared";

export const LAYERIZE_DRAFT_VERSION = 1 as const;

export type LayerizeDraftLayer = {
  index: number;
  layoutBounds?: { x: number; y: number; width: number; height: number };
  bbox?: { x: number; y: number; w: number; h: number };
  hidden?: boolean;
  editable?: EditableLayer;
  textMode?: "svg" | "font";
};

export type LayerizeDraft = {
  version: typeof LAYERIZE_DRAFT_VERSION;
  taskId: string;
  layers: LayerizeDraftLayer[];
};

export function layerizeDraftKey(taskId: string) {
  return `berryon:layerize-edits:v1:${taskId}`;
}

export function readLayerizeDraft(taskId: string): LayerizeDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(layerizeDraftKey(taskId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LayerizeDraft>;
    if (
      parsed.version !== LAYERIZE_DRAFT_VERSION ||
      parsed.taskId !== taskId ||
      !Array.isArray(parsed.layers)
    )
      return null;
    const layers = parsed.layers.map(parseDraftLayer);
    if (layers.some((layer) => layer === null)) return null;
    return { version: LAYERIZE_DRAFT_VERSION, taskId, layers: layers as LayerizeDraftLayer[] };
  } catch {
    return null;
  }
}

function finiteRecord(value: unknown, keys: readonly string[]) {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return keys.every((key) => typeof record[key] === "number" && Number.isFinite(record[key]));
}

function parseDraftLayer(value: unknown): LayerizeDraftLayer | null {
  if (!value || typeof value !== "object") return null;
  const layer = value as Record<string, unknown>;
  if (!Number.isInteger(layer.index) || (layer.index as number) < 0) return null;
  if (layer.hidden !== undefined && typeof layer.hidden !== "boolean") return null;
  if (layer.textMode !== undefined && layer.textMode !== "svg" && layer.textMode !== "font")
    return null;
  if (layer.bbox !== undefined && !finiteRecord(layer.bbox, ["x", "y", "w", "h"])) return null;
  if (
    layer.layoutBounds !== undefined &&
    !finiteRecord(layer.layoutBounds, ["x", "y", "width", "height"])
  )
    return null;
  if (layer.editable !== undefined && !editableLayerSchema.safeParse(layer.editable).success)
    return null;
  return {
    index: layer.index as number,
    ...(layer.bbox ? { bbox: layer.bbox as LayerizeDraftLayer["bbox"] } : {}),
    ...(layer.layoutBounds
      ? { layoutBounds: layer.layoutBounds as LayerizeDraftLayer["layoutBounds"] }
      : {}),
    ...(layer.hidden !== undefined ? { hidden: layer.hidden } : {}),
    ...(layer.editable ? { editable: layer.editable as EditableLayer } : {}),
    ...(layer.textMode ? { textMode: layer.textMode } : {}),
  };
}

export function writeLayerizeDraft(draft: LayerizeDraft) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(layerizeDraftKey(draft.taskId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearLayerizeDraft(taskId: string) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(layerizeDraftKey(taskId));
    return true;
  } catch {
    return false;
  }
}

export function updateLayerizeDraft(
  taskId: string,
  current: LayerizeDraft | null,
  patch: LayerizeDraftLayer,
): LayerizeDraft {
  const layers = [...(current?.taskId === taskId ? current.layers : [])];
  const index = layers.findIndex((layer) => layer.index === patch.index);
  if (index < 0) layers.push(patch);
  else layers[index] = { ...layers[index], ...patch };
  return { version: LAYERIZE_DRAFT_VERSION, taskId, layers };
}

export function applyLayerizeDraft<T extends { index: number }>(
  layers: T[],
  draft: LayerizeDraft | null,
): Array<T & Omit<LayerizeDraftLayer, "index">> {
  if (!draft) return layers;
  const patches = new Map(draft.layers.map((layer) => [layer.index, layer]));
  return layers.map((layer) => ({ ...layer, ...patches.get(layer.index) }));
}
