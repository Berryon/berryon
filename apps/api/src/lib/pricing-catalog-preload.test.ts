import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { preloadPricingTariffsForCatalog } from "./pricing-catalog-preload";
import {
  refreshPricingTariffsIfStale,
  resetPricingTariffsLoaderForTests,
  setPricingTariffsReaderForTests,
} from "./pricing-tariffs-loader";

const snapshot = {
  schemaVersion: 1,
  revision: "000001-20261219T130000Z-preload",
  updatedAt: "2026-12-19T13:00:00Z",
  profiles: {},
};

afterEach(() => resetPricingTariffsLoaderForTests());

describe("preloadPricingTariffsForCatalog", () => {
  it("loads the tariff catalog before invoking the next handler", async () => {
    const reader = vi
      .fn()
      .mockResolvedValue({ status: "ok", text: JSON.stringify(snapshot), etag: '"preload-1"' });
    setPricingTariffsReaderForTests(reader);
    const next = vi.fn();
    const app = new Hono();
    app.use(preloadPricingTariffsForCatalog);
    app.get("/", (c) => {
      next();
      return c.json({ loaded: true });
    });

    const response = await app.request("/");

    expect(response.status).toBe(200);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(await response.json()).toEqual({ loaded: true });
    expect((await refreshPricingTariffsIfStale())?.revision).toBe(snapshot.revision);
  });

  it("returns 503 PRICING_UNAVAILABLE and does not continue when no snapshot loads", async () => {
    resetPricingTariffsLoaderForTests();
    setPricingTariffsReaderForTests(async () => ({ status: "not_found" }));
    const next = vi.fn();
    const app = new Hono();
    app.use(preloadPricingTariffsForCatalog);
    app.get("/", (c) => {
      next();
      return c.json({ loaded: true });
    });

    const response = await app.request("/");

    expect(response.status).toBe(503);
    expect(next).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      success: false,
      error: { code: "PRICING_UNAVAILABLE" },
    });
  });
});
