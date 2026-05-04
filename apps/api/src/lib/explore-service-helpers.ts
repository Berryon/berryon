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
    requestPayload: promptIsPublic ? (params.asset.requestPayloadSnapshot ?? null) : null,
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
