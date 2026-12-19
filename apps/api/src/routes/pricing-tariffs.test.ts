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
  markupRate: 0.25,
  profiles: {
    "video-muse-video-2": {
      baseMicroUsd: 80_000,
    },
  },
  pausedModels: ["fal/seedream-4.5"],
};

const catalogModel = {
  id: "catalog-seedance-3.0" as const,
  name: "Seedance 3.0",
  adapter: "apimart-seedance-text-v1" as const,
  upstreamModel: "seedance-3.0",
  durations: [4, 5, 8],
  defaultDuration: 8,
  aspectRatios: ["auto", "16:9", "9:16"] as const,
  defaultResolution: "720p" as const,
  rates: { "480p": 100_000, "720p": 200_000, "1080p": 400_000 },
};

const catalogSnapshot: PricingTariffSnapshot = {
  ...sampleSnapshot,
  revision: "000003-20261219T120000Z-33334444",
  updatedAt: "2026-12-19T12:00:00Z",
  videoModels: [catalogModel],
};

describe("GET /api/pricing-tariffs", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetPricingTariffsLoaderForTests();
  });

  it("returns active tariffs and 16-hex pricingVersion without intermediate caching", async () => {
    setPricingTariffsReaderForTests(async () => ({
      status: "ok",
      text: JSON.stringify(sampleSnapshot),
      etag: '"etag-2"',
    }));
    const res = await pricingTariffsRoute.request("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as {
      success: boolean;
      data: { tariffs: PricingTariffSnapshot | null; pricingVersion: string };
    };
    expect(body.success).toBe(true);
    expect(body.data.tariffs?.revision).toBe(sampleSnapshot.revision);
    expect(body.data.pricingVersion).toMatch(/^[a-f0-9]{16}$/);
  });

  it("returns the full catalog only with catalog=1 and keeps legacy v1 compatible", async () => {
    const reader = vi.fn(async () => ({
      status: "ok" as const,
      text: JSON.stringify(catalogSnapshot),
      etag: '"etag-catalog"',
    }));
    setPricingTariffsReaderForTests(reader);

    const catalogRes = await pricingTariffsRoute.request("/?catalog=1");
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.headers.get("Cache-Control")).toBe("no-store");
    const catalogBody = (await catalogRes.json()) as {
      success: boolean;
      data: { tariffs: PricingTariffSnapshot | null; pricingVersion: string };
    };
    expect(catalogBody.data.tariffs).toEqual(catalogSnapshot);
    expect(catalogBody.data.tariffs?.videoModels).toEqual([catalogModel]);

    const legacyRes = await pricingTariffsRoute.request("/");
    expect(legacyRes.status).toBe(200);
    expect(legacyRes.headers.get("Cache-Control")).toBe("no-store");
    const legacyBody = (await legacyRes.json()) as {
      success: boolean;
      data: { tariffs: PricingTariffSnapshot | null; pricingVersion: string };
    };
    const { videoModels: _videoModels, ...expectedLegacy } = catalogSnapshot;
    expect(legacyBody.data.tariffs).toEqual(expectedLegacy);
    expect(legacyBody.data.tariffs).not.toHaveProperty("videoModels");
    expect(legacyBody.data.tariffs?.revision).toBe(catalogSnapshot.revision);
    expect(legacyBody.data.pricingVersion).toBe(catalogBody.data.pricingVersion);
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("returns null tariffs without calling R2 in self-host mode even for catalog=1", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    const reader = vi.fn();
    setPricingTariffsReaderForTests(reader);
    const res = await pricingTariffsRoute.request("/?catalog=1");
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
