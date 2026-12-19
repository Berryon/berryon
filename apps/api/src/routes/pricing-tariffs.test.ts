import type { PricingTariffSnapshot } from "@repo/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resetPricingTariffsLoaderForTests,
  setPricingTariffsReaderForTests,
} from "../lib/pricing-tariffs-loader";
import pricingTariffsRoute from "./pricing-tariffs";

const sampleSnapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "000002-20261218T120000Z-11112222",
  updatedAt: "2026-12-18T12:00:00Z",
  profiles: {
    "video-muse-video-2": {
      baseMicroUsd: 80_000,
    },
  },
};

describe("GET /api/pricing-tariffs", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetPricingTariffsLoaderForTests();
  });

  it("returns active tariffs and 16-hex pricingVersion with short CDN caching", async () => {
    setPricingTariffsReaderForTests(async () => ({
      status: "ok",
      text: JSON.stringify(sampleSnapshot),
      etag: '"etag-2"',
    }));
    const res = await pricingTariffsRoute.request("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=30, stale-while-revalidate=60");
    const body = (await res.json()) as {
      success: boolean;
      data: { tariffs: PricingTariffSnapshot | null; pricingVersion: string };
    };
    expect(body.success).toBe(true);
    expect(body.data.tariffs?.revision).toBe(sampleSnapshot.revision);
    expect(body.data.pricingVersion).toMatch(/^[a-f0-9]{16}$/);
  });

  it("returns null tariffs without calling R2 in self-host mode", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    const reader = vi.fn();
    setPricingTariffsReaderForTests(reader);
    const res = await pricingTariffsRoute.request("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=300");
    const body = (await res.json()) as {
      success: boolean;
      data: { tariffs: PricingTariffSnapshot | null; pricingVersion: string };
    };
    expect(body.data.tariffs).toBeNull();
    expect(body.data.pricingVersion).toMatch(/^[a-f0-9]{16}$/);
    expect(reader).not.toHaveBeenCalled();
  });
});
