import { z } from "zod";
import { MICRO_USD_MAX } from "../config/pricing-tariff-store";
import type { VideoAspectRatio, VideoResolution } from "./ai-image";
import { aiModelSchema, type CatalogVideoModelId, videoModelSchema } from "./generation-model";

export const CATALOG_VIDEO_MODEL_ADAPTER = "apimart-seedance-text-v1" as const;
export const CATALOG_VIDEO_RESOLUTIONS = [
  "480p",
  "720p",
  "1080p",
] as const satisfies readonly VideoResolution[];
export type CatalogVideoResolution = (typeof CATALOG_VIDEO_RESOLUTIONS)[number];
export const CATALOG_VIDEO_ASPECT_RATIOS = [
  "auto",
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
] as const satisfies readonly VideoAspectRatio[];
export type CatalogVideoAspectRatio = (typeof CATALOG_VIDEO_ASPECT_RATIOS)[number];
export const CATALOG_VIDEO_DURATION_MIN = 4;
export const CATALOG_VIDEO_DURATION_MAX = 30;
export const MAX_CATALOG_VIDEO_MODELS = 50;

const MAX_UPSTREAM_MODEL_LENGTH = 64;
const MAX_NAME_LENGTH = 80;
const SAFE_SLUG_PATTERN = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const UPSTREAM_MODEL_PATTERN = /^seedance-[a-z0-9]+(?:[.-][a-z0-9]+)*$/;

export type CatalogVideoPricingProfileId = CatalogVideoModelId;

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029) {
      return true;
    }
  }
  return false;
}

function isSafeCatalogSlug(value: string): boolean {
  return (
    value.length >= 1 && value.length <= MAX_UPSTREAM_MODEL_LENGTH && SAFE_SLUG_PATTERN.test(value)
  );
}

function isValidCatalogUpstreamModel(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.length < 1 || value.length > MAX_UPSTREAM_MODEL_LENGTH) return false;
  if (!UPSTREAM_MODEL_PATTERN.test(value)) return false;
  if (videoModelSchema.safeParse(value).success) return false;
  if (aiModelSchema.safeParse(value).success) return false;
  return true;
}

export function isCatalogVideoModelId(id: string): id is CatalogVideoModelId {
  if (typeof id !== "string" || !id.startsWith("catalog-")) return false;
  return isSafeCatalogSlug(id.slice("catalog-".length));
}

export const catalogVideoModelIdSchema = z.custom<CatalogVideoModelId>(
  (value) => typeof value === "string" && isCatalogVideoModelId(value),
  { message: "Invalid catalog video model ID" },
);

const catalogRateMicroUsdSchema = z.number().int().min(1).max(MICRO_USD_MAX);

const catalogRatesObjectSchema = z
  .strictObject({
    "480p": catalogRateMicroUsdSchema.optional(),
    "720p": catalogRateMicroUsdSchema.optional(),
    "1080p": catalogRateMicroUsdSchema.optional(),
  })
  .refine(
    (rates) => CATALOG_VIDEO_RESOLUTIONS.some((resolution) => rates[resolution] !== undefined),
    { message: "At least one resolution rate is required" },
  );

const catalogRatesSchema = z.preprocess((value) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return undefined;
  if (Object.getOwnPropertySymbols(value).length > 0) return undefined;
  return value;
}, catalogRatesObjectSchema);

const catalogDurationsSchema = z
  .array(z.number().int().min(CATALOG_VIDEO_DURATION_MIN).max(CATALOG_VIDEO_DURATION_MAX))
  .min(1)
  .max(CATALOG_VIDEO_DURATION_MAX - CATALOG_VIDEO_DURATION_MIN + 1)
  .refine(
    (durations) =>
      durations.every(
        (duration, index) => index === 0 || duration > (durations[index - 1] as number),
      ),
    { message: "Durations must be strictly ascending without duplicates" },
  )
  .readonly();

const catalogAspectRatiosSchema = z
  .array(z.enum(CATALOG_VIDEO_ASPECT_RATIOS))
  .min(1)
  .max(CATALOG_VIDEO_ASPECT_RATIOS.length)
  .refine((aspectRatios) => new Set(aspectRatios).size === aspectRatios.length, {
    message: "Aspect ratios must be unique",
  })
  .readonly();

export const catalogVideoModelSchema = z
  .strictObject({
    id: catalogVideoModelIdSchema,
    name: z
      .string()
      .refine((value) => !hasControlCharacter(value), {
        message: "Name must not contain control characters or line breaks",
      })
      .trim()
      .min(1)
      .max(MAX_NAME_LENGTH),
    adapter: z.literal(CATALOG_VIDEO_MODEL_ADAPTER),
    upstreamModel: z
      .string()
      .max(MAX_UPSTREAM_MODEL_LENGTH)
      .refine((value) => isValidCatalogUpstreamModel(value), {
        message: "Invalid upstream model ID",
      }),
    durations: catalogDurationsSchema,
    defaultDuration: z
      .number()
      .int()
      .min(CATALOG_VIDEO_DURATION_MIN)
      .max(CATALOG_VIDEO_DURATION_MAX),
    aspectRatios: catalogAspectRatiosSchema,
    defaultResolution: z.enum(CATALOG_VIDEO_RESOLUTIONS),
    rates: catalogRatesSchema,
  })
  .superRefine((model, ctx) => {
    if (model.id !== `catalog-${model.upstreamModel}`) {
      ctx.addIssue({
        code: "custom",
        path: ["id"],
        message: "Catalog model ID must be catalog-<upstreamModel>",
      });
    }
    if (!model.durations.includes(model.defaultDuration)) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultDuration"],
        message: "Default duration must be one of the configured durations",
      });
    }
    if (
      !Object.hasOwn(model.rates, model.defaultResolution) ||
      model.rates[model.defaultResolution] === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultResolution"],
        message: "Default resolution must have a configured rate",
      });
    }
  });

export type CatalogVideoModel = z.infer<typeof catalogVideoModelSchema>;

export const storedVideoModelSchema = z.union([videoModelSchema, catalogVideoModelIdSchema]);
export type StoredVideoModel = z.infer<typeof storedVideoModelSchema>;
