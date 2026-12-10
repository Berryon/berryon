import type { AspectRatio } from "@repo/shared";
import type { TLAssetId, TLImageShape, TLShape, TLShapeId } from "tldraw";
import { getClosestSeedreamAspectRatio } from "./annotation-edit-utils";

interface ShapeHierarchyReader {
  getShape: (id: TLShapeId) => TLShape | undefined;
  getSortedChildIdsForParent: (id: TLShapeId) => TLShapeId[];
}

interface OriginalAssetReader {
  getShape: (id: TLShapeId) => TLShape | undefined;
  getAsset: (id: TLAssetId) => { type: string; props: { src?: string | null } } | undefined;
}

/**
 * Returns true when `shape` is a decomposed artwork group (either carrying
 * decomposition/export bounds metadata or containing `decomposed-layer` children).
 */
export function isDecomposedGroupShape(
  editor: ShapeHierarchyReader,
  shape: TLShape | undefined | null,
): boolean {
  if (shape?.type !== "group") return false;
  const meta = shape.meta as Record<string, unknown> | undefined;
  if (meta?.exportBounds || meta?.decompositionSourceId) return true;
  const childIds = editor.getSortedChildIdsForParent(shape.id);
  return childIds.some((childId) => {
    const child = editor.getShape(childId);
    return (child?.meta as Record<string, unknown> | undefined)?.source === "decomposed-layer";
  });
}

/**
 * Resolves the original source image URL for a decomposed group if the source
 * shape is still present on the canvas and backed by an uploaded/CDN URL.
 */
export function resolveDecomposedGroupOriginalUrl(
  editor: OriginalAssetReader,
  group: TLShape,
): string | null {
  const sourceId = (group.meta as Record<string, unknown> | undefined)?.decompositionSourceId;
  if (typeof sourceId !== "string" || !sourceId) return null;
  const sourceShape = editor.getShape(sourceId as TLShapeId);
  if (sourceShape?.type !== "image") return null;
  const assetId = (sourceShape as TLImageShape).props.assetId;
  if (!assetId) return null;
  const asset = editor.getAsset(assetId);
  const src = asset?.type === "image" ? asset.props.src : null;
  if (!src || !/^https?:\/\//i.test(src)) return null;
  return src;
}

/**
 * Builds the Nano Banana 3 prompt for layer recomposition: locks the user's arranged
 * layout from image 1 while harmonizing lighting, cast shadows, ambient occlusion,
 * color temperature, and seamless edges.
 */
export function buildLayerRecomposePrompt(hasOriginalSource: boolean): string {
  const referenceLine = hasOriginalSource
    ? "Reference image 2 is the original source photograph before layer editing; match its overall color grading, photographic style, lens character, and surface realism without reverting any layout edits from image 1."
    : "Maintain a cohesive photographic style, realistic materials, and natural depth across the entire frame.";

  return [
    "Reference image 1 is the user's edited layered composition.",
    "Preserve the exact object layout, positions, scales, rotations, cropping, and subject identities exactly as arranged in image 1.",
    "Do not move, resize, remove, or invent any objects.",
    "Naturally harmonize lighting direction, cast contact shadows, ambient occlusion, color temperature, reflections, and seamless boundary edges across every foreground subject and background surface so the scene looks photographed in one single coherent shot.",
    referenceLine,
  ].join(" ");
}

export function getDecomposedGroupAspectRatio(width: number, height: number): AspectRatio {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return "auto";
  }
  return getClosestSeedreamAspectRatio(width, height);
}
