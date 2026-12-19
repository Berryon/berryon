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
