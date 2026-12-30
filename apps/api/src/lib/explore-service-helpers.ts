import { createHash } from "node:crypto";
import type { ExploreAssetDetail, ExploreMediaType, ExploreWorkSummary } from "@repo/shared";
import { inArray } from "drizzle-orm";
import { db } from "../db";
import type { user } from "../db/schema";
import { exploreAssets, type exploreWorks } from "../db/schema";

type ExploreWorkRow = typeof exploreWorks.$inferSelect;
type ExploreAssetRow = typeof exploreAssets.$inferSelect;
type UserRow = typeof user.$inferSelect;
type SummaryCoverAsset = Pick<ExploreAssetRow, "id" | "resultUrlSnapshot" | "width" | "height">;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const HIDDEN_REFERENCE_PAYLOAD_FIELDS = new Set(
  "appliedReferenceImages editBaseUrl endImage endImageUrl end_image end_image_url exactLogo executionSpec imageUrl imageUrls imageData image_data image_url image_urls inputImage inputImageUrl input_image input_image_url input_image_urls maskImage maskData mask_data maskImageUrl maskUrl mask_image mask_image_url mask_url preparedInputUrls referenceAssets referenceAudios referenceImage referenceImageUrl referenceImageUrls referenceImages reference_image reference_image_url reference_image_urls reference_images referenceVideos sourceImage sourceImageUrl source_image source_image_url source_image_urls sourceReferenceImages sourceVideo sourceVideoUrl source_video source_video_url source_video_urls startImage startImageUrl start_image start_image_url videoUrl video_url".split(
    " ",
  ),
);

const PROMPT_PAYLOAD_FIELDS = new Set(["prompt", "displayPrompt", "negativePrompt"]);
const MEDIA_LINK_PATTERN = /^\s*(?:[a-z][a-z0-9+.-]*:\/\/|data:|blob:)/i;

const IMAGE_REFERENCE_PAYLOAD_FIELDS = new Set(
  "endImage endImageUrl end_image end_image_url imageUrl imageUrls image_url image_urls inputImage inputImageUrl input_image input_image_url input_image_urls referenceImage referenceImageUrl referenceImageUrls referenceImages reference_image reference_image_url reference_image_urls reference_images sourceImage sourceImageUrl source_image source_image_url source_image_urls startImage startImageUrl start_image start_image_url".split(
    " ",
  ),
);

const VIDEO_REFERENCE_PAYLOAD_FIELDS = new Set(
  "sourceVideo sourceVideoUrl source_video source_video_url source_video_urls videoUrl video_url".split(
    " ",
  ),
);

type PublicReferenceSummary = ExploreAssetDetail["references"][number];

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
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as { payload?: unknown; prompt?: unknown };
  if (typeof record.prompt === "string") {
    return record.prompt;
  }

  if (record.payload && typeof record.payload === "object") {
    const nestedPrompt = (record.payload as { prompt?: unknown }).prompt;
    if (typeof nestedPrompt === "string") {
      return nestedPrompt;
    }
  }

  return null;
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
  if (Number.isNaN(updatedAt.getTime()) || !UUID_PATTERN.test(id)) {
    return null;
  }

  return { updatedAt, id };
}

export async function getAssetsByWorkIds(workIds: string[]) {
  if (workIds.length === 0) {
    return [];
  }

  return db
    .select()
    .from(exploreAssets)
    .where(inArray(exploreAssets.workId, workIds))
    .orderBy(exploreAssets.sortOrder, exploreAssets.createdAt);
}

export async function getSummaryAssetsByWorkIds(workIds: string[]) {
  if (workIds.length === 0) {
    return [];
  }

  return db
    .select({
      id: exploreAssets.id,
      workId: exploreAssets.workId,
      resultUrlSnapshot: exploreAssets.resultUrlSnapshot,
      width: exploreAssets.width,
      height: exploreAssets.height,
    })
    .from(exploreAssets)
    .where(inArray(exploreAssets.workId, workIds))
    .orderBy(exploreAssets.sortOrder, exploreAssets.createdAt);
}

function stripHiddenReferencePayloadFields(value: unknown): unknown {
  if (typeof value === "string") return MEDIA_LINK_PATTERN.test(value) ? undefined : value;
  if (Array.isArray(value)) {
    const kept = value
      .map((item) => stripHiddenReferencePayloadFields(item))
      .filter((item) => item !== undefined);
    return value.length > 0 && kept.length === 0 ? undefined : kept;
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (HIDDEN_REFERENCE_PAYLOAD_FIELDS.has(key)) continue;
    const kept = PROMPT_PAYLOAD_FIELDS.has(key)
      ? nestedValue
      : stripHiddenReferencePayloadFields(nestedValue);
    if (kept !== undefined) sanitized[key] = kept;
  }

  return sanitized;
}

function stripExecutionSpecs(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => stripExecutionSpecs(item));
  if (!value || typeof value !== "object") return value;

  const sanitized: Record<string, unknown> = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (key !== "executionSpec") sanitized[key] = stripExecutionSpecs(nestedValue);
  }
  return sanitized;
}

export function sanitizePublicRequestPayload(
  payload: unknown,
  referencesArePublic: boolean,
): ExploreAssetDetail["requestPayload"] {
  if (payload == null) {
    return null;
  }

  if (referencesArePublic) {
    return stripExecutionSpecs(payload) as ExploreAssetDetail["requestPayload"];
  }

  return (stripHiddenReferencePayloadFields(payload) ??
    null) as ExploreAssetDetail["requestPayload"];
}

function createStableReferenceMediaId(url: string) {
  const bytes = Buffer.from(createHash("sha1").update(url).digest("hex").slice(0, 32), "hex");
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

function getPublicUrl(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function inferMediaType(url: string, fallback: ExploreMediaType): ExploreMediaType {
  const pathname = new URL(url).pathname.toLowerCase();
  if (
    pathname.endsWith(".mp4") ||
    pathname.endsWith(".mov") ||
    pathname.endsWith(".webm") ||
    pathname.endsWith(".m4v")
  ) {
    return "video";
  }
  return fallback;
}

function collectUrlsFromValue(
  value: unknown,
  fallbackMediaType: ExploreMediaType,
  references: PublicReferenceSummary[],
  seenUrls: Set<string>,
) {
  const url = getPublicUrl(value);
  if (url) {
    if (!seenUrls.has(url)) {
      seenUrls.add(url);
      references.push({
        mediaId: createStableReferenceMediaId(url),
        url,
        mediaType: inferMediaType(url, fallbackMediaType),
        width: null,
        height: null,
      });
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectUrlsFromValue(item, fallbackMediaType, references, seenUrls);
    }
    return;
  }

  if (!value || typeof value !== "object") {
    return;
  }

  const record = value as Record<string, unknown>;
  collectUrlsFromValue(record.url, fallbackMediaType, references, seenUrls);
  collectUrlsFromValue(record.src, fallbackMediaType, references, seenUrls);
  collectUrlsFromValue(record.r2Url, fallbackMediaType, references, seenUrls);
}

function getReferenceFieldMediaType(key: string): ExploreMediaType | null {
  if (IMAGE_REFERENCE_PAYLOAD_FIELDS.has(key)) {
    return "image";
  }
  if (VIDEO_REFERENCE_PAYLOAD_FIELDS.has(key)) {
    return "video";
  }
  return null;
}

function collectReferenceMedia(
  value: unknown,
  references: PublicReferenceSummary[],
  seenUrls: Set<string>,
) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectReferenceMedia(item, references, seenUrls);
    }
    return;
  }

  if (!value || typeof value !== "object") {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    const mediaType = getReferenceFieldMediaType(key);
    if (mediaType) {
      collectUrlsFromValue(nestedValue, mediaType, references, seenUrls);
    }
    collectReferenceMedia(nestedValue, references, seenUrls);
  }
}

export function extractPublicReferencesFromPayload(
  payload: unknown,
): ExploreAssetDetail["references"] {
  const references: PublicReferenceSummary[] = [];
  collectReferenceMedia(payload, references, new Set());
  return references;
}

export function buildSummary(params: {
  work: ExploreWorkRow;
  author: Pick<UserRow, "id" | "name" | "image">;
  mediaCount: number;
  coverAsset: SummaryCoverAsset | null;
}): ExploreWorkSummary {
  const coverAsset = params.coverAsset;

  return {
    id: params.work.id,
    slug: params.work.slug,
    title: params.work.title,
    description: params.work.description,
    category: params.work.category,
    publicCategorySlug: params.work.publicCategorySlug,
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
    mediaId: params.asset.mediaId ?? params.asset.id,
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
    references: referencesArePublic
      ? extractPublicReferencesFromPayload(params.asset.requestPayloadSnapshot)
      : [],
    createdAt: toIso(params.asset.createdAt),
  };
}

export function groupAssetsByWorkId<T extends { workId: string }>(assets: T[]) {
  const grouped = new Map<string, T[]>();

  for (const asset of assets) {
    const current = grouped.get(asset.workId) ?? [];
    current.push(asset);
    grouped.set(asset.workId, current);
  }

  return grouped;
}

export function pickCoverAsset<T extends { id: string }>(work: ExploreWorkRow, assets: T[]) {
  if (!work.coverAssetId) {
    return null;
  }

  return assets.find((asset) => asset.id === work.coverAssetId) ?? null;
}
