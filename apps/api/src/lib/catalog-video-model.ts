import {
  catalogVideoModelRate,
  catalogVideoModelToConfig,
  getVideoModelConfig,
  isAvailableVideoModel,
  isCatalogVideoModelId,
  type PricingTariffSnapshot,
  resolveCatalogVideoModel,
  type VideoAspectRatio,
  type VideoModel,
  type VideoModelConfig,
  type VideoResolution,
} from "@repo/shared";
import { isDesktopCloud } from "./desktop-cloud-session";
import { isSelfHostMode } from "./self-host-mode";

type CatalogVideoEntry = NonNullable<ReturnType<typeof resolveCatalogVideoModel>>["model"];

export interface CatalogVideoRequestShape {
  duration?: number;
  resolution?: VideoResolution | string;
  aspectRatio?: VideoAspectRatio | string;
  referenceImages?: readonly unknown[];
  referenceImage?: unknown;
  referenceVideos?: readonly unknown[];
  referenceAudios?: readonly unknown[];
  referenceVideoSeconds?: readonly unknown[];
  referenceAudioSeconds?: readonly unknown[];
  referenceAssets?: readonly unknown[];
  startImage?: unknown;
  endImage?: unknown;
  videoInputMode?: unknown;
}

export function resolveApiCatalogVideoEntry(
  modelId: string,
  tariffs?: PricingTariffSnapshot | null,
): { model: CatalogVideoEntry; available: boolean } | null {
  if ((isSelfHostMode() && !isDesktopCloud()) || !isCatalogVideoModelId(modelId)) return null;
  return resolveCatalogVideoModel(modelId, tariffs) ?? null;
}

export function getValidatedCatalogVideoModel(
  modelId: string,
  tariffs?: PricingTariffSnapshot | null,
): CatalogVideoEntry | null {
  const resolved = resolveApiCatalogVideoEntry(modelId, tariffs);
  return resolved?.available ? resolved.model : null;
}

function getCatalogRateMicroUsd(entry: CatalogVideoEntry, resolution: string): number | null {
  const value = catalogVideoModelRate(entry, resolution);
  return Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : null;
}

export function resolveCatalogVideoDuration(
  entry: CatalogVideoEntry,
  duration?: number,
): number | null {
  const resolved = duration ?? entry.defaultDuration;
  return Number.isInteger(resolved) && entry.durations.includes(resolved) ? resolved : null;
}

export function resolveCatalogVideoResolution(
  entry: CatalogVideoEntry,
  resolution?: VideoResolution | string,
): VideoResolution | null {
  const resolved = resolution ?? entry.defaultResolution;
  if (typeof resolved !== "string") return null;
  return getCatalogRateMicroUsd(entry, resolved) === null ? null : (resolved as VideoResolution);
}

export function resolveCatalogVideoAspectRatio(
  entry: CatalogVideoEntry,
  aspectRatio?: VideoAspectRatio | string,
): VideoAspectRatio | null {
  const resolved =
    aspectRatio ?? (entry.aspectRatios.includes("16:9") ? "16:9" : entry.aspectRatios[0]);
  return typeof resolved === "string" &&
    (entry.aspectRatios as readonly string[]).includes(resolved)
    ? (resolved as VideoAspectRatio)
    : null;
}

export function pinCatalogVideoRequest<
  T extends {
    duration?: number;
    resolution?: VideoResolution;
    aspectRatio?: VideoAspectRatio;
  },
>(
  entry: CatalogVideoEntry,
  request: T,
): T & { duration: number; resolution: VideoResolution; aspectRatio: VideoAspectRatio } {
  const duration = resolveCatalogVideoDuration(entry, request.duration);
  const resolution = resolveCatalogVideoResolution(entry, request.resolution);
  const aspectRatio = resolveCatalogVideoAspectRatio(entry, request.aspectRatio);
  if (duration === null || resolution === null || aspectRatio === null) {
    throw new Error(`Catalog video model ${entry.id} cannot resolve the requested parameters`);
  }
  return { ...request, duration, resolution, aspectRatio };
}

export function catalogVideoRequestHasMedia(request: CatalogVideoRequestShape): boolean {
  return Boolean(
    (request.referenceImages?.length ?? 0) > 0 ||
      request.referenceImage ||
      (request.referenceVideos?.length ?? 0) > 0 ||
      (request.referenceAudios?.length ?? 0) > 0 ||
      (request.referenceVideoSeconds?.length ?? 0) > 0 ||
      (request.referenceAudioSeconds?.length ?? 0) > 0 ||
      (request.referenceAssets?.length ?? 0) > 0 ||
      request.startImage !== undefined ||
      request.endImage !== undefined ||
      request.videoInputMode !== undefined,
  );
}

export function catalogEntryToVideoModelConfig(entry: CatalogVideoEntry): VideoModelConfig {
  return catalogVideoModelToConfig(entry);
}

function getCatalogVideoModelConfig(
  modelId: string,
  tariffs?: PricingTariffSnapshot | null,
): VideoModelConfig | null {
  const entry = getValidatedCatalogVideoModel(modelId, tariffs);
  return entry ? catalogEntryToVideoModelConfig(entry) : null;
}

export function resolveApiVideoModelConfig(
  modelId: string,
  tariffs?: PricingTariffSnapshot | null,
): VideoModelConfig | null {
  if (isCatalogVideoModelId(modelId)) return getCatalogVideoModelConfig(modelId, tariffs);
  return getVideoModelConfig(modelId as VideoModel) ?? null;
}

export function isApiAvailableVideoModel(
  modelId: string,
  tariffs?: PricingTariffSnapshot | null,
): boolean {
  if (isCatalogVideoModelId(modelId)) {
    return getValidatedCatalogVideoModel(modelId, tariffs) !== null;
  }
  return isAvailableVideoModel(modelId);
}
