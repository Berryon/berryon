import { describe, expect, it } from "vitest";
import { MICRO_USD_MAX } from "../config/pricing-tariff-store";
import {
  CATALOG_VIDEO_ASPECT_RATIOS,
  CATALOG_VIDEO_MODEL_ADAPTER,
  CATALOG_VIDEO_RESOLUTIONS,
  catalogVideoModelSchema,
  isCatalogVideoModelId,
  MAX_CATALOG_VIDEO_MODELS,
  storedVideoModelSchema,
} from "./video-model-catalog";

const validModel = {
  id: "catalog-seedance-3-mini",
  name: "Seedance 3 Mini",
  adapter: CATALOG_VIDEO_MODEL_ADAPTER,
  upstreamModel: "seedance-3-mini",
  durations: [4, 5, 6, 10],
  defaultDuration: 5,
  aspectRatios: ["auto", "16:9", "9:16"],
  defaultResolution: "720p",
  rates: { "480p": 50_000, "720p": 100_000, "1080p": 250_000 },
} as const;

const parsePatched = (patch: Record<string, unknown>) =>
  catalogVideoModelSchema.safeParse({ ...validModel, ...patch });
const paired = (upstreamModel: string) => ({ id: `catalog-${upstreamModel}`, upstreamModel });

describe("catalog video model schema", () => {
  it("accepts the compact Seedance APIMart text-to-video template", () => {
    expect(catalogVideoModelSchema.parse(validModel)).toEqual(validModel);
    expect(CATALOG_VIDEO_MODEL_ADAPTER).toBe("apimart-seedance-text-v1");
    expect(CATALOG_VIDEO_RESOLUTIONS).toEqual(["480p", "720p", "1080p"]);
    expect(CATALOG_VIDEO_ASPECT_RATIOS).toEqual([
      "auto",
      "21:9",
      "16:9",
      "4:3",
      "1:1",
      "3:4",
      "9:16",
    ]);
    expect(
      catalogVideoModelSchema.parse({
        ...validModel,
        rates: { "480p": 1, "1080p": MICRO_USD_MAX },
        defaultResolution: "480p",
      }).rates,
    ).toEqual({ "480p": 1, "1080p": MICRO_USD_MAX });
    expect(parsePatched(paired("seedance-3.0-preview")).success).toBe(true);
  });

  it("rejects malformed IDs and non-Seedance, spoofed, or unmatching upstream models", () => {
    for (const patch of [
      { id: "catalog-other" },
      { id: "seedance-3-mini" },
      { id: "catalog-" },
      { id: "catalog-Seedance-3" },
      { id: "catalog-../seedance" },
      { id: "catalog-a/b" },
      { id: "catalog-__proto__" },
      { upstreamModel: "seedance-3-lite" },
      { upstreamModel: "" },
    ]) {
      expect(parsePatched(patch).success, JSON.stringify(patch)).toBe(false);
    }
    for (const upstreamModel of [
      "Seedance-3",
      "seedance 3",
      "seedance/3",
      ".seedance",
      "seedance.",
      "seedance--3",
      "seedance-",
      "kling-video-3",
      "nano-banana-2",
      "catalog-x",
      "seedance-2.5",
      "seedance-2-5-flash",
      "seedance-2.0",
      "a".repeat(65),
    ]) {
      expect(parsePatched(paired(upstreamModel)).success, upstreamModel).toBe(false);
    }
  });

  it("rejects invalid names, control characters, adapters, and unknown properties", () => {
    const badNames = [
      "",
      "   ",
      "x".repeat(81),
      "Seedance\n3",
      "Seedance\r3",
      "Seedance\t3",
      "Seedance\u00003",
      "Seedance\u007f3",
      "Seedance\u20283",
    ];
    for (const name of badNames) expect(parsePatched({ name }).success, name).toBe(false);
    for (const patch of [
      { adapter: "apimart-video" },
      { url: "https://example.com/generate" },
      { program: "custom" },
      { maxReferenceImages: 0 },
      { supportsAudio: true },
      { supportsFirstFrame: true },
    ]) {
      expect(parsePatched(patch).success, JSON.stringify(patch)).toBe(false);
    }
  });

  it("requires ascending unique durations in 4..30 and a configured default", () => {
    for (const patch of [
      { durations: [] },
      { durations: [3, 4] },
      { durations: [4, 31] },
      { durations: [4, 4] },
      { durations: [5, 4] },
      { durations: [4.5, 5] },
      { durations: [4, 5], defaultDuration: 6 },
      { durations: [4, 5], defaultDuration: 5, defaultResolution: "1080p", rates: { "480p": 1 } },
    ]) {
      expect(parsePatched(patch).success, JSON.stringify(patch)).toBe(false);
    }
    const allowedDurations = Array.from({ length: 27 }, (_, index) => index + 4);
    expect(parsePatched({ durations: allowedDurations, defaultDuration: 30 }).success).toBe(true);
  });

  it("allows only the Seedance aspect-ratio subset without duplicates", () => {
    for (const aspectRatios of [
      [],
      ["16:9", "16:9"],
      ["16:9", "3:2"],
      ["2:3"],
      ["5:4"],
      ["16/9"],
      ["1080p"],
    ]) {
      expect(parsePatched({ aspectRatios }).success, JSON.stringify(aspectRatios)).toBe(false);
    }
  });

  it("requires a non-empty strict rate table with positive bounded integer rates", () => {
    for (const patch of [
      { rates: {} },
      { rates: { "480p": undefined } },
      { rates: { "720p": 0 }, defaultResolution: "720p" },
      { rates: { "720p": -1 }, defaultResolution: "720p" },
      { rates: { "720p": 1.5 }, defaultResolution: "720p" },
      { rates: { "720p": "100" }, defaultResolution: "720p" },
      { rates: { "720p": MICRO_USD_MAX + 1 }, defaultResolution: "720p" },
      { rates: { "720p": 100, "4k": 100 } },
      { rates: { "720p": 100, constructor: 100 } },
      { rates: { "720p": 100, prototype: 100 } },
      { defaultResolution: "1080p", rates: { "480p": 100, "720p": 100 } },
      { defaultResolution: "768p" },
      { defaultResolution: "2k" },
    ]) {
      expect(parsePatched(patch).success, JSON.stringify(patch)).toBe(false);
    }
    expect(parsePatched({ rates: JSON.parse('{"720p":100,"__proto__":100}') }).success).toBe(false);
    expect(parsePatched({ rates: Object.create({ "720p": 100 }) }).success).toBe(false);
    expect(
      parsePatched({ rates: Object.assign(Object.create(null), { "720p": 100 }) }).success,
    ).toBe(true);
  });

  it("keeps the catalog ID syntax guard pure and snapshot-independent", () => {
    for (const valid of [
      "catalog-seedance-3-mini",
      "catalog-seedance-3.0-preview",
      "catalog-seedance-2.5",
      "catalog-nano-banana-2",
      "catalog-catalog-x",
      "catalog-future-model",
    ]) {
      expect(isCatalogVideoModelId(valid), valid).toBe(true);
    }
    for (const invalid of [
      "seedance-2.5",
      "catalog-",
      "catalog-Seedance-3",
      "catalog-../x",
      "catalog-a/b",
      "catalog-__proto__",
      "catalog-.x",
      "catalog--x",
      `catalog-${"a".repeat(65)}`,
    ]) {
      expect(isCatalogVideoModelId(invalid), invalid).toBe(false);
    }
    expect(isCatalogVideoModelId(7 as unknown as string)).toBe(false);
  });

  it("keeps stored schemas permissive for built-ins and syntactically valid catalog ids", () => {
    for (const valid of [
      "seedance-2.5",
      "catalog-seedance-3-mini",
      "catalog-seedance-2.5",
      "catalog-nano-banana-2",
    ]) {
      expect(storedVideoModelSchema.safeParse(valid).success, valid).toBe(true);
    }
    for (const invalid of ["catalog-../x", "catalog-", "catalog-Seedance-3", "catalog-__proto__"]) {
      expect(storedVideoModelSchema.safeParse(invalid).success, invalid).toBe(false);
    }
    expect(MAX_CATALOG_VIDEO_MODELS).toBeGreaterThan(0);
  });
});
