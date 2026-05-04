import type {
  ExploreAssetDetail,
  ExploreMediaType,
  ExploreWorkDetail,
  ExploreWorkSummary,
} from "@repo/shared";
import { exploreAssets, exploreWorks, user } from "../db/schema";

type ExploreWorkRow = typeof exploreWorks.$inferSelect;
type ExploreAssetRow = typeof exploreAssets.$inferSelect;
type UserRow = typeof user.$inferSelect;

const HIDDEN_REFERENCE_PAYLOAD_FIELDS = new Set([
  "endImage",
  "endImageUrl",
  "end_image",
  "end_image_url",
  "imageUrl",
  "imageUrls",
  "imageData",
  "image_data",
  "image_url",
  "image_urls",
  "inputImage",
  "inputImageUrl",
  "input_image",
  "input_image_url",
  "input_image_urls",
  "maskImage",
  "maskData",
  "mask_data",
  "maskImageUrl",
  "maskUrl",
  "mask_image",
  "mask_image_url",
  "mask_url",
  "referenceImage",
  "referenceImageUrl",
  "referenceImageUrls",
  "referenceImages",
  "reference_image",
  "reference_image_url",
  "reference_image_urls",
  "reference_images",
  "sourceImage",
  "sourceImageUrl",
  "source_image",
  "source_image_url",
  "source_image_urls",
  "sourceVideo",
  "sourceVideoUrl",
  "source_video",
  "source_video_url",
  "source_video_urls",
  "startImage",
  "startImageUrl",
  "start_image",
  "start_image_url",
  "videoUrl",
  "video_url",
]);

function toIso(date: Date) {
  return date.toISOString();
}

export function asMediaType(value: string): ExploreMediaType {
  if (value === "video") {
    return "video";
  }
  return "image";
}

export function getPromptFromPayload(payload: unknown) {
  if (!payload || typeof payload !== "object" || !("prompt" in payload)) {
    return null;
  }

  const prompt = (payload as { prompt?: unknown }).prompt;
  return typeof prompt === "string" ? prompt : null;
}

export function createCursor(work: Pick<ExploreWorkRow, "updatedAt" | "id">) {
  return `${work.updatedAt.toISOString()}|${work.id}`;
}

export function parseCursor(cursor: string | null) {
  if (!cursor) {
    return null;
  }

  const separatorIndex = cursor.indexOf("|");
  if (separatorIndex <= 0) {
    return null;
  }

  const updatedAt = new Date(cursor.slice(0, separatorIndex));
  const id = cursor.slice(separatorIndex + 1);
  if (Number.isNaN(updatedAt.getTime()) || !id) {
    return null;
  }

  return { updatedAt, id };
}

function stripHiddenReferencePayloadFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stripHiddenReferencePayloadFields(item));
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (!HIDDEN_REFERENCE_PAYLOAD_FIELDS.has(key)) {
      sanitized[key] = stripHiddenReferencePayloadFields(nestedValue);
    }
  }

  return sanitized;
}

function sanitizePublicRequestPayload(
  payload: unknown,
  referencesArePublic: boolean,
): ExploreAssetDetail["requestPayload"] {
  if (payload == null) {
    return null;
  }

  if (referencesArePublic) {
    return payload as ExploreAssetDetail["requestPayload"];
  }

  return stripHiddenReferencePayloadFields(payload) as ExploreAssetDetail["requestPayload"];
}

export function buildSummary(params: {
  work: ExploreWorkRow;
  author: Pick<UserRow, "id" | "name" | "image">;
  mediaCount: number;
  coverAsset: ExploreAssetRow | null;
}): ExploreWorkSummary {
  const coverAsset = params.coverAsset;

  return {
    id: params.work.id,
    slug: params.work.slug,
    title: params.work.title,
    description: params.work.description,
    category: params.work.category,
    tags: params.work.tags,
    coverAssetId: params.work.coverAssetId,
    coverUrl: coverAsset?.resultUrlSnapshot ?? null,
    coverWidth: coverAsset?.width ?? null,
    coverHeight: coverAsset?.height ?? null,
    mediaCount: params.mediaCount,
    remixAllowed: params.work.remixAllowed,
    author: {
      id: params.author.id,
      name: params.author.name,
      image: params.author.image,
    },
    createdAt: toIso(params.work.createdAt),
    updatedAt: toIso(params.work.updatedAt),
  };
}

export function buildAssetDetail(params: {
  work: ExploreWorkRow;
  asset: ExploreAssetRow;
}): ExploreAssetDetail {
  const promptIsPublic = params.work.promptVisibility === "public";
  const referencesArePublic = params.work.referencesVisibility === "public";

  return {
    id: params.asset.id,
    workId: params.asset.workId,
    generationTaskId: params.asset.generationTaskId,
    mediaId: params.asset.mediaId,
    mediaType: asMediaType(params.asset.mediaType),
    url: params.asset.resultUrlSnapshot,
    width: params.asset.width,
    height: params.asset.height,
    duration: params.asset.duration,
    title: params.asset.title,
    sortOrder: params.asset.sortOrder,
    prompt: promptIsPublic ? params.asset.promptSnapshot : null,
    provider: params.asset.provider,
    providerModel: params.asset.providerModel,
    requestPayload: promptIsPublic
      ? sanitizePublicRequestPayload(params.asset.requestPayloadSnapshot, referencesArePublic)
      : null,
    references: referencesArePublic ? [] : [],
    createdAt: toIso(params.asset.createdAt),
  };
}

export function groupAssetsByWorkId(assets: ExploreAssetRow[]) {
  const grouped = new Map<string, ExploreAssetRow[]>();

  for (const asset of assets) {
    const current = grouped.get(asset.workId) ?? [];
    current.push(asset);
    grouped.set(asset.workId, current);
  }

  return grouped;
}

export function pickCoverAsset(work: ExploreWorkRow, assets: ExploreAssetRow[]) {
  if (!work.coverAssetId) {
    return null;
  }

  return assets.find((asset) => asset.id === work.coverAssetId) ?? null;
}
