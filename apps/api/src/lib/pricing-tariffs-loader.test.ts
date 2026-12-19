import { getActivePricingTariffs, type PricingTariffSnapshot } from "@repo/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PRICING_TARIFFS_ERROR_BACKOFF_MS,
  PRICING_TARIFFS_TTL_MS,
  refreshPricingTariffsIfStale,
  resetPricingTariffsLoaderForTests,
  setPricingTariffsReaderForTests,
} from "./pricing-tariffs-loader";

const sampleSnapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "000001-20261218T120000Z-abcd1234",
  updatedAt: "2026-12-18T12:00:00Z",
  markupRate: 0.25,
  profiles: {
    "video-muse-video-2": {
      baseMicroUsd: 90_000,
    },
  },
  pausedModels: ["fal/seedream-4.5"],
};

describe("pricing-tariffs-loader", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetPricingTariffsLoaderForTests();
  });

  it("caches loaded snapshot, sends etag on TTL expiry, and handles 304", async () => {
    const reader = vi
      .fn()
      .mockResolvedValueOnce({
        status: "ok",
        text: JSON.stringify(sampleSnapshot),
        etag: '"etag-1"',
      })
      .mockResolvedValueOnce({
        status: "not_modified",
        etag: '"etag-1"',
      });
    setPricingTariffsReaderForTests(reader);

    const first = await refreshPricingTariffsIfStale({ nowMs: 1_000 });
    expect(first?.revision).toBe(sampleSnapshot.revision);
    expect(getActivePricingTariffs()?.markupRate).toBe(0.25);

    const cached = await refreshPricingTariffsIfStale({
      nowMs: 1_000 + PRICING_TARIFFS_TTL_MS - 1,
    });
    expect(cached?.revision).toBe(sampleSnapshot.revision);
    expect(reader).toHaveBeenCalledTimes(1);

    const revalidated = await refreshPricingTariffsIfStale({
      nowMs: 1_000 + PRICING_TARIFFS_TTL_MS,
    });
    expect(revalidated?.revision).toBe(sampleSnapshot.revision);
    expect(reader).toHaveBeenCalledTimes(2);
    expect(reader.mock.calls[1]?.[0]?.ifNoneMatch).toBe('"etag-1"');
  });

  it("blocks a cold start without a valid snapshot and retries after backoff", async () => {
    const reader = vi
      .fn()
      .mockResolvedValueOnce({ status: "not_found" })
      .mockResolvedValueOnce({ status: "ok", text: JSON.stringify(sampleSnapshot) });
    setPricingTariffsReaderForTests(reader);
    for (const nowMs of [1, 2]) {
      await expect(refreshPricingTariffsIfStale({ nowMs })).rejects.toThrow(
        "Pricing temporarily unavailable",
      );
    }
    expect(reader).toHaveBeenCalledTimes(1);
    await expect(
      refreshPricingTariffsIfStale({ nowMs: 1 + PRICING_TARIFFS_ERROR_BACKOFF_MS }),
    ).resolves.toEqual(sampleSnapshot);
  });

  it("retains active tariffs when current.json disappears", async () => {
    const reader = vi
      .fn()
      .mockResolvedValueOnce({
        status: "ok",
        text: JSON.stringify(sampleSnapshot),
        etag: '"etag-1"',
      })
      .mockResolvedValueOnce({ status: "not_found" });
    setPricingTariffsReaderForTests(reader);

    await refreshPricingTariffsIfStale({ nowMs: 1_000 });
    expect(getActivePricingTariffs()).not.toBeNull();

    const cleared = await refreshPricingTariffsIfStale({ nowMs: 1_000 + PRICING_TARIFFS_TTL_MS });
    expect(cleared).toEqual(sampleSnapshot);
    expect(getActivePricingTariffs()).toEqual(sampleSnapshot);
  });

  it("retains last good snapshot and backs off on invalid JSON or read errors", async () => {
    const reader = vi
      .fn()
      .mockResolvedValueOnce({
        status: "ok",
        text: JSON.stringify(sampleSnapshot),
        etag: '"etag-1"',
      })
      .mockResolvedValueOnce({
        status: "ok",
        text: '{"schemaVersion":99}',
        etag: '"bad"',
      })
      .mockRejectedValueOnce(new Error("network down"));
    setPricingTariffsReaderForTests(reader);

    await refreshPricingTariffsIfStale({ nowMs: 1_000 });
    const afterInvalid = await refreshPricingTariffsIfStale({
      nowMs: 1_000 + PRICING_TARIFFS_TTL_MS,
    });
    expect(afterInvalid?.revision).toBe(sampleSnapshot.revision);

    await refreshPricingTariffsIfStale({
      nowMs: 1_000 + PRICING_TARIFFS_TTL_MS + PRICING_TARIFFS_ERROR_BACKOFF_MS - 1,
    });
    expect(reader).toHaveBeenCalledTimes(2);

    const afterNetworkError = await refreshPricingTariffsIfStale({
      nowMs: 1_000 + PRICING_TARIFFS_TTL_MS + PRICING_TARIFFS_ERROR_BACKOFF_MS,
    });
    expect(afterNetworkError?.revision).toBe(sampleSnapshot.revision);
    expect(reader).toHaveBeenCalledTimes(3);
  });

  it("deduplicates concurrent refreshes and skips in self-host mode", async () => {
    let resolveRead: ((value: { status: "ok"; text: string; etag: string }) => void) | undefined;
    const reader = vi.fn(
      () =>
        new Promise<{ status: "ok"; text: string; etag: string }>((resolve) => {
          resolveRead = resolve;
        }),
    );
    setPricingTariffsReaderForTests(reader);

    const p1 = refreshPricingTariffsIfStale({ nowMs: 1_000 });
    const p2 = refreshPricingTariffsIfStale({ nowMs: 1_000 });
    expect(reader).toHaveBeenCalledTimes(1);
    resolveRead?.({ status: "ok", text: JSON.stringify(sampleSnapshot), etag: '"etag-1"' });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1?.revision).toBe(sampleSnapshot.revision);
    expect(r2?.revision).toBe(sampleSnapshot.revision);

    vi.stubEnv("SELF_HOST_MODE", "true");
    const selfHostResult = await refreshPricingTariffsIfStale({ force: true, nowMs: 5_000 });
    expect(selfHostResult).toBeNull();
    expect(reader).toHaveBeenCalledTimes(1);
  });
});
