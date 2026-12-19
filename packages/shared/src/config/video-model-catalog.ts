import { z } from "zod";
import { type CatalogVideoModelId, videoModelSchema } from "../schemas/generation-model";
import {
  CATALOG_VIDEO_RESOLUTIONS,
  type CatalogVideoModel,
  catalogVideoModelSchema,
  isCatalogVideoModelId,
} from "../schemas/video-model-catalog";
import type { VideoModelConfig } from "./model-registry";
import { getActivePricingTariffs, isGenerationModelPaused } from "./pricing-tariff-store";
import type { PricingTariffSnapshot } from "./pricing-tariffs";

export interface ResolvedCatalogVideoModel {
  model: CatalogVideoModel;
  available: boolean;
}

function resolveSnapshot(tariffs?: PricingTariffSnapshot | null): PricingTariffSnapshot | null {
  return tariffs === undefined ? getActivePricingTariffs() : tariffs;
}

function parseSnapshotModel(candidate: unknown): CatalogVideoModel | undefined {
  const parsed = catalogVideoModelSchema.safeParse(candidate);
  return parsed.success ? parsed.data : undefined;
}

function isCatalogModelPaused(
  model: CatalogVideoModel,
  snapshot: PricingTariffSnapshot | null,
): boolean {
  return (
    isGenerationModelPaused(
      { modelId: model.id, provider: "apimart", providerModel: model.upstreamModel },
      snapshot,
    ) ||
    isGenerationModelPaused(
      { modelId: model.id, provider: "apimart", providerModel: model.id },
      snapshot,
    )
  );
}

export function resolveCatalogVideoModel(
  id: string,
  tariffs?: PricingTariffSnapshot | null,
): ResolvedCatalogVideoModel | undefined {
  if (typeof id !== "string" || !isCatalogVideoModelId(id)) return undefined;
  const snapshot = resolveSnapshot(tariffs);
  const candidate = snapshot?.videoModels?.find(
    (entry) => entry !== null && typeof entry === "object" && entry.id === id,
  );
  if (candidate === undefined) return undefined;
  const model = parseSnapshotModel(candidate);
  if (!model) return undefined;
  return { model, available: !isCatalogModelPaused(model, snapshot) };
}

export function getCatalogVideoModel(
  id: string,
  tariffs?: PricingTariffSnapshot | null,
): CatalogVideoModel | undefined {
  return resolveCatalogVideoModel(id, tariffs)?.model;
}

export function isCatalogVideoModelAvailable(
  id: string,
  tariffs?: PricingTariffSnapshot | null,
): boolean {
  return resolveCatalogVideoModel(id, tariffs)?.available === true;
}

export function listAvailableCatalogVideoModels(
  tariffs?: PricingTariffSnapshot | null,
): CatalogVideoModel[] {
  const snapshot = resolveSnapshot(tariffs);
  const seen = new Set<string>();
  const models: CatalogVideoModel[] = [];
  for (const candidate of snapshot?.videoModels ?? []) {
    const rawId =
      candidate !== null && typeof candidate === "object"
        ? (candidate as { id?: unknown }).id
        : undefined;
    if (typeof rawId === "string") {
      if (seen.has(rawId)) continue;
      seen.add(rawId);
    }
    const model = parseSnapshotModel(candidate);
    if (!model) continue;
    if (isCatalogModelPaused(model, snapshot)) continue;
    models.push(model);
  }
  return models;
}

export function catalogVideoModelRate(
  model: CatalogVideoModel,
  resolution: string,
): number | undefined {
  if (!Object.hasOwn(model.rates, resolution)) return undefined;
  return (model.rates as Partial<Record<string, number>>)[resolution];
}

export function catalogVideoModelToConfig(model: CatalogVideoModel): VideoModelConfig {
  const supportedResolutions = CATALOG_VIDEO_RESOLUTIONS.filter(
    (resolution) => model.rates[resolution] !== undefined,
  );
  return {
    id: model.id,
    name: model.name,
    provider: "apimart",
    supportedDurations: [...model.durations],
    defaultDuration: model.defaultDuration,
    supportedAspectRatios: [...model.aspectRatios],
    supportedResolutions: [...supportedResolutions],
    supportsAudio: true,
    maxReferenceImages: 0,
  };
}

export function unavailableCatalogVideoModelConfig(
  id: CatalogVideoModelId,
  name: string = id,
): VideoModelConfig {
  return {
    id,
    name,
    provider: "apimart",
    supportedDurations: [],
    supportedAspectRatios: [],
    supportedResolutions: [],
    supportsAudio: true,
    maxReferenceImages: 0,
  };
}

export const activeVideoModelSchema = z.union([
  videoModelSchema,
  z.custom<CatalogVideoModelId>(
    (value) =>
      typeof value === "string" &&
      isCatalogVideoModelId(value) &&
      isCatalogVideoModelAvailable(value),
    { message: "Unknown or unavailable catalog video model" },
  ),
]);

export type ActiveVideoModel = z.infer<typeof activeVideoModelSchema>;
