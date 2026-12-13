import {
  type AIModel,
  type GenerateImage,
  getImageModelConfig,
  quoteImageMicroUsd,
} from "@repo/shared";
import { clampImageParamsForModel } from "@/lib/generation-params";
import {
  type ImageEditRegion,
  mapDisplayPointToAsset,
  mapDisplayRectToAsset,
} from "@/lib/image-crop-utils";
import type {
  AnnotationKind,
  AnnotationPromptNode,
  ImageAnnotation,
  NormalizedPoint,
  NormalizedRect,
  ResizeCorner,
} from "./annotation-edit-types";

export const ANNOTATION_EDIT_MODEL_IDS = [
  "nano-banana-3",
  "seedream-5-pro",
  "gpt-image-2",
  "gpt-image-2.5-flare",
  "gpt-image-2.5-sunburst",
  "nano-banana-2",
] as const satisfies readonly AIModel[];
export type AnnotationEditModelId = (typeof ANNOTATION_EDIT_MODEL_IDS)[number];
export const DEFAULT_ANNOTATION_EDIT_MODEL_ID: AnnotationEditModelId = "nano-banana-3";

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

/** The draft stays in display coordinates. Only the guide uses the full source image. */
export function mapDisplayAnnotationsToAsset(
  annotations: readonly ImageAnnotation[],
  region: ImageEditRegion,
): ImageAnnotation[] {
  return annotations.map((annotation) => {
    if (annotation.kind === "point") {
      return { ...annotation, point: mapDisplayPointToAsset(annotation.point, region) };
    }
    if (annotation.kind === "area") {
      return { ...annotation, rect: mapDisplayRectToAsset(annotation.rect, region) };
    }
    return {
      ...annotation,
      paths: annotation.paths.map((path) =>
        path.map((point) => mapDisplayPointToAsset(point, region)),
      ),
    };
  });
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
  if (annotation.kind === "stroke") {
    const points = annotation.paths.flat();
    const dx = Math.max(
      -Math.min(...points.map((p) => p.x)),
      Math.min(delta.x, 1 - Math.max(...points.map((p) => p.x))),
    );
    const dy = Math.max(
      -Math.min(...points.map((p) => p.y)),
      Math.min(delta.y, 1 - Math.max(...points.map((p) => p.y))),
    );
    return {
      ...annotation,
      paths: annotation.paths.map((path) => path.map((p) => ({ x: p.x + dx, y: p.y + dy }))),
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
      kind: "stroke";
      geometry: NormalizedPoint[][];
      existing: readonly ImageAnnotation[];
    }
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
  const label = `${{ area: "Area", point: "Point", stroke: "Sketch" }[input.kind]} ${ordinal}`;
  const base = { id: input.id, label, color: color.value, colorName: color.name };

  if (input.kind === "stroke") return { ...base, kind: "stroke", paths: input.geometry };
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
  modelId: AnnotationEditModelId;
  originalImageUrl: string;
  guideImageUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  doc: AnnotationPromptNode;
  annotations: readonly ImageAnnotation[];
}): GenerateImage {
  const params = getAnnotationEditGenerationParams(
    input.modelId,
    input.sourceWidth,
    input.sourceHeight,
  );
  return {
    projectId: input.projectId,
    prompt: compileAnnotationEditPrompt(input.doc, input.annotations),
    model: input.modelId,
    aspectRatio: params.aspectRatio,
    imageSize: params.imageSize,
    numberOfImages: params.numberOfImages,
    referenceImages: [input.originalImageUrl, input.guideImageUrl],
    quality: params.quality,
    width: params.width,
    height: params.height,
  };
}

export function getAnnotationEditGenerationParams(
  modelId: AnnotationEditModelId,
  sourceWidth: number,
  sourceHeight: number,
) {
  const model = getImageModelConfig(modelId);
  return clampImageParamsForModel(model, {
    aspectRatio: model.supportsCustomDimensions
      ? "auto"
      : getClosestSeedreamAspectRatio(sourceWidth, sourceHeight),
    imageSize: "2K",
    numberOfImages: 1,
  });
}

export function getAnnotationEditMicroUsd(
  modelId: AnnotationEditModelId,
  sourceWidth: number,
  sourceHeight: number,
) {
  const params = getAnnotationEditGenerationParams(modelId, sourceWidth, sourceHeight);
  return quoteImageMicroUsd({
    modelId,
    referenceImageCount: 2,
    imageSize: params.imageSize,
    numberOfImages: params.numberOfImages,
    quality: params.quality,
    aspectRatio: params.aspectRatio,
    width: params.width,
    height: params.height,
  }).microUsd;
}

export function compileAnnotationEditPrompt(
  doc: AnnotationPromptNode,
  annotations: readonly ImageAnnotation[],
): string {
  const instructions = getAnnotationUserPrompt(doc, annotations, true);

  return [
    "Reference image 1 is the untouched source image and is the fidelity source.",
    "Reference image 2 is the same image with visual edit annotations used to locate edits and indicate intended shapes and proportions.",
    "Apply the following edit instructions:",
    instructions,
    "Keep all unmarked regions, composition, identity, lighting, and texture unchanged.",
    "Do not reproduce any annotation marks, labels, points, rectangles, freehand strokes, or guide colors in the final image.",
  ].join("\n");
}

export type { AnnotationKind };

export function getAnnotationUserPrompt(
  doc: AnnotationPromptNode,
  annotations: readonly ImageAnnotation[],
  includeGuideDetails = false,
): string {
  const byId = new Map(annotations.map((annotation) => [annotation.id, annotation]));
  return walkPrompt(doc, (node) => {
    if (node.type === "text") return node.text ?? "";
    if (node.type !== "annotationReference") return "";
    const id = node.attrs?.annotationId;
    const annotation = typeof id === "string" ? byId.get(id) : undefined;
    if (!annotation) return "";
    if (!includeGuideDetails) return `[${annotation.label}]`;
    const marker = { area: "rectangle", point: "point", stroke: "freehand sketch" }[
      annotation.kind
    ];
    return `[${annotation.label}, marked by the ${annotation.colorName} ${marker}]`;
  }).trim();
}
