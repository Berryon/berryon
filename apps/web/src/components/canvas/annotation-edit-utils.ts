import type { GenerateImage } from "@repo/shared";
import type {
  AnnotationKind,
  AnnotationPromptNode,
  ImageAnnotation,
  NormalizedPoint,
  NormalizedRect,
} from "./annotation-edit-types";

export const ANNOTATION_EDIT_MODEL_ID = "seedream-5-lite" as const;
export const ANNOTATION_EDIT_IMAGE_SIZE = "2K" as const;

interface ScreenPoint {
  x: number;
  y: number;
}

interface ScreenBounds extends ScreenPoint {
  w: number;
  h: number;
}

const ANNOTATION_COLORS = [
  { value: "#8b5cf6", name: "violet" },
  { value: "#06b6d4", name: "cyan" },
  { value: "#f59e0b", name: "amber" },
  { value: "#f43f5e", name: "rose" },
] as const;

function clampUnit(value: number) {
  return Math.min(1, Math.max(0, value));
}

export function normalizeImagePoint(point: ScreenPoint, bounds: ScreenBounds): NormalizedPoint {
  return {
    x: clampUnit((point.x - bounds.x) / bounds.w),
    y: clampUnit((point.y - bounds.y) / bounds.h),
  };
}

export function normalizeDragRect(
  start: ScreenPoint,
  end: ScreenPoint,
  bounds: ScreenBounds,
): NormalizedRect {
  const first = normalizeImagePoint(start, bounds);
  const second = normalizeImagePoint(end, bounds);
  return {
    x: Math.min(first.x, second.x),
    y: Math.min(first.y, second.y),
    w: Math.abs(first.x - second.x),
    h: Math.abs(first.y - second.y),
  };
}

export function moveImageAnnotation(
  annotation: ImageAnnotation,
  delta: NormalizedPoint,
): ImageAnnotation {
  if (annotation.kind === "point") {
    return {
      ...annotation,
      point: {
        x: clampUnit(annotation.point.x + delta.x),
        y: clampUnit(annotation.point.y + delta.y),
      },
    };
  }
  return {
    ...annotation,
    rect: {
      ...annotation.rect,
      x: Math.min(1 - annotation.rect.w, Math.max(0, annotation.rect.x + delta.x)),
      y: Math.min(1 - annotation.rect.h, Math.max(0, annotation.rect.y + delta.y)),
    },
  };
}

export type ResizeCorner = "top-left" | "top-right" | "bottom-right" | "bottom-left";

export function resizeNormalizedRect(
  rect: NormalizedRect,
  corner: ResizeCorner,
  delta: NormalizedPoint,
  minSize = 0.03,
): NormalizedRect {
  const left = rect.x;
  const top = rect.y;
  const right = rect.x + rect.w;
  const bottom = rect.y + rect.h;
  const movesLeft = corner === "top-left" || corner === "bottom-left";
  const movesTop = corner === "top-left" || corner === "top-right";
  const nextLeft = movesLeft ? Math.min(right - minSize, Math.max(0, left + delta.x)) : left;
  const nextTop = movesTop ? Math.min(bottom - minSize, Math.max(0, top + delta.y)) : top;
  const nextRight = movesLeft ? right : Math.max(left + minSize, Math.min(1, right + delta.x));
  const nextBottom = movesTop ? bottom : Math.max(top + minSize, Math.min(1, bottom + delta.y));

  return {
    x: nextLeft,
    y: nextTop,
    w: nextRight - nextLeft,
    h: nextBottom - nextTop,
  };
}

type CreateAnnotationInput =
  | {
      id: string;
      kind: "point";
      geometry: NormalizedPoint;
      existing: readonly ImageAnnotation[];
    }
  | {
      id: string;
      kind: "area";
      geometry: NormalizedRect;
      existing: readonly ImageAnnotation[];
    };

export function createImageAnnotation(input: CreateAnnotationInput): ImageAnnotation {
  const ordinal = input.existing.filter((item) => item.kind === input.kind).length + 1;
  const color = ANNOTATION_COLORS[input.existing.length % ANNOTATION_COLORS.length];
  const label = `${input.kind === "area" ? "Area" : "Point"} ${ordinal}`;
  const base = { id: input.id, label, color: color.value, colorName: color.name };

  if (input.kind === "area") {
    return { ...base, kind: "area", rect: input.geometry };
  }
  return { ...base, kind: "point", point: input.geometry };
}

function walkPrompt(
  node: AnnotationPromptNode,
  visit: (node: AnnotationPromptNode) => string,
): string {
  const own = visit(node);
  const children = node.content?.map((child) => walkPrompt(child, visit)).join("") ?? "";
  const suffix = node.type === "paragraph" ? "\n" : node.type === "hardBreak" ? "\n" : "";
  return `${own}${children}${suffix}`;
}

export function getReferencedAnnotationIds(doc: AnnotationPromptNode): string[] {
  const ids: string[] = [];
  walkPrompt(doc, (node) => {
    if (node.type !== "annotationReference") return "";
    const id = node.attrs?.annotationId;
    if (typeof id === "string" && !ids.includes(id)) ids.push(id);
    return "";
  });
  return ids;
}

export function hasAnnotationEditInstructions(
  doc: AnnotationPromptNode,
  annotations: readonly ImageAnnotation[],
): boolean {
  const validIds = new Set(annotations.map((annotation) => annotation.id));
  const hasValidReference = getReferencedAnnotationIds(doc).some((id) => validIds.has(id));
  const instructionText = walkPrompt(doc, (node) =>
    node.type === "text" ? (node.text ?? "") : "",
  );
  return hasValidReference && instructionText.trim().length > 0;
}

const SEEDREAM_ASPECT_RATIOS = ["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9", "21:9"] as const;

export function getClosestSeedreamAspectRatio(width: number, height: number) {
  const target = width / height;
  let best: (typeof SEEDREAM_ASPECT_RATIOS)[number] = "1:1";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const ratio of SEEDREAM_ASPECT_RATIOS) {
    const [ratioWidth, ratioHeight] = ratio.split(":").map(Number);
    const distance = Math.abs(Math.log(target / (ratioWidth / ratioHeight)));
    if (distance < bestDistance) {
      best = ratio;
      bestDistance = distance;
    }
  }
  return best;
}

export function buildAnnotationEditRequest(input: {
  projectId: string;
  originalImageUrl: string;
  guideImageUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  doc: AnnotationPromptNode;
  annotations: readonly ImageAnnotation[];
}): GenerateImage {
  return {
    projectId: input.projectId,
    prompt: compileAnnotationEditPrompt(input.doc, input.annotations),
    model: ANNOTATION_EDIT_MODEL_ID,
    aspectRatio: getClosestSeedreamAspectRatio(input.sourceWidth, input.sourceHeight),
    imageSize: ANNOTATION_EDIT_IMAGE_SIZE,
    numberOfImages: 1,
    referenceImages: [input.originalImageUrl, input.guideImageUrl],
  };
}

export function compileAnnotationEditPrompt(
  doc: AnnotationPromptNode,
  annotations: readonly ImageAnnotation[],
): string {
  const byId = new Map(annotations.map((annotation) => [annotation.id, annotation]));
  const instructions = walkPrompt(doc, (node) => {
    if (node.type === "text") return node.text ?? "";
    if (node.type !== "annotationReference") return "";
    const id = node.attrs?.annotationId;
    const annotation = typeof id === "string" ? byId.get(id) : undefined;
    if (!annotation) return "";
    const marker = annotation.kind === "area" ? "rectangle" : "point";
    return `[${annotation.label}, marked by the ${annotation.colorName} ${marker}]`;
  }).trim();

  return [
    "Reference image 1 is the untouched source image and is the fidelity source.",
    "Reference image 2 is the same image with visual edit annotations used only to locate edits.",
    "Apply the following edit instructions:",
    instructions,
    "Keep all unmarked regions, composition, identity, lighting, and texture unchanged.",
    "Do not reproduce any annotation marks, labels, points, rectangles, or guide colors in the final image.",
  ].join("\n");
}

export type { AnnotationKind };
