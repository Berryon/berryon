import type { PricingTariffSnapshot } from "@repo/shared";
import { expect, it } from "vitest";
import { computePricingVersionHex } from "./pricing-version";

it("identifies a tariff independently of key order and distinguishes active promotions", () => {
  const profile = {
    baseMicroUsd: 90_000,
    promo: { multiplier: 0.95, startsAt: "2026-12-19T00:00:00Z", endsAt: "2026-12-20T00:00:00Z" },
  };
  const snapshot: PricingTariffSnapshot = {
    schemaVersion: 1,
    revision: "first",
    updatedAt: "2026-12-18T00:00:00Z",
    profiles: { "video-muse-video-2": profile },
  };
  const start = Date.parse(profile.promo.startsAt);
  const version = computePricingVersionHex(snapshot, start);
  expect(version).toBe(
    computePricingVersionHex(
      {
        ...snapshot,
        profiles: {
          "video-muse-video-2": { promo: profile.promo, baseMicroUsd: profile.baseMicroUsd },
        },
      },
      start,
    ),
  );
  expect(version).not.toBe(computePricingVersionHex(snapshot, start - 1));
  expect(version).not.toBe(computePricingVersionHex(snapshot, Date.parse(profile.promo.endsAt)));
  expect(version).not.toBe(computePricingVersionHex({ ...snapshot, revision: "second" }, start));
});

it("distinguishes catalog video model rate sheets in the pricing version", () => {
  const base = {
    schemaVersion: 1 as const,
    revision: "catalog-rev",
    updatedAt: "2026-12-19T00:00:00Z",
    profiles: {},
  };
  const catalogModel: NonNullable<PricingTariffSnapshot["videoModels"]>[number] = {
    id: "catalog-seedance-3.0",
    name: "Seedance 3.0",
    adapter: "apimart-seedance-text-v1",
    upstreamModel: "seedance-3.0",
    durations: [4, 5, 8],
    defaultDuration: 8,
    aspectRatios: ["auto", "16:9"],
    defaultResolution: "720p",
    rates: { "720p": 200_000 },
  };
  const version = computePricingVersionHex({ ...base, videoModels: [catalogModel] }, 1_000);
  expect(version).not.toBe(computePricingVersionHex(base, 1_000));
  expect(version).not.toBe(
    computePricingVersionHex(
      { ...base, videoModels: [{ ...catalogModel, rates: { "720p": 210_000 } }] },
      1_000,
    ),
  );
});
