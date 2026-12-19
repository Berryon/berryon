import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { getActivePricingTariffs, type PricingTariffSnapshot } from "@repo/shared";
import { env } from "../env";
import {
  refreshWebPricingTariffs,
  resetWebPricingTariffsClientForTests,
  WEB_PRICING_TARIFFS_TTL_MS,
} from "./pricing-tariffs-client";

const sampleSnapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "000001-20261218T120000Z-aaaa1111",
  updatedAt: "2026-12-18T12:00:00Z",
  profiles: {
    "video-muse-video-2": {
      baseMicroUsd: 90_000,
    },
  },
};

afterEach(() => {
  resetWebPricingTariffsClientForTests();
});

test("fetches and caches tariffs inside browser and refreshes when forced", async () => {
  const previousWindow = globalThis.window;
  const previousSelfHost = env.VITE_SELF_HOST_MODE;
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  env.VITE_SELF_HOST_MODE = false;
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls += 1;
    return new Response(
      JSON.stringify({
        success: true,
        data: { tariffs: sampleSnapshot, pricingVersion: "0123456789abcdef" },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  try {
    const first = await refreshWebPricingTariffs({ nowMs: 1_000, fetchImpl });
    assert.equal(first?.revision, sampleSnapshot.revision);
    assert.equal(getActivePricingTariffs()?.revision, sampleSnapshot.revision);
    assert.equal(calls, 1);

    await refreshWebPricingTariffs({ nowMs: 1_000 + WEB_PRICING_TARIFFS_TTL_MS - 1, fetchImpl });
    assert.equal(calls, 1);

    await refreshWebPricingTariffs({ force: true, nowMs: 2_000, fetchImpl });
    assert.equal(calls, 2);
  } finally {
    env.VITE_SELF_HOST_MODE = previousSelfHost;
    Object.defineProperty(globalThis, "window", { value: previousWindow, configurable: true });
  }
});

test("skips fetching during self-host mode and preserves snapshot on invalid payload", async () => {
  const previousWindow = globalThis.window;
  const previousSelfHost = env.VITE_SELF_HOST_MODE;
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  let calls = 0;
  try {
    env.VITE_SELF_HOST_MODE = true;
    const skipped = await refreshWebPricingTariffs({
      nowMs: 1_000,
      fetchImpl: async () => {
        calls += 1;
        throw new Error("should not run");
      },
    });
    assert.equal(skipped, null);
    assert.equal(calls, 0);

    env.VITE_SELF_HOST_MODE = false;
    await refreshWebPricingTariffs({
      nowMs: 1_000,
      fetchImpl: async () =>
        new Response(JSON.stringify({ success: true, data: { tariffs: sampleSnapshot } }), {
          status: 200,
        }),
    });
    const afterBad = await refreshWebPricingTariffs({
      force: true,
      nowMs: 2_000,
      fetchImpl: async () =>
        new Response(JSON.stringify({ success: true, data: { tariffs: { bad: true } } }), {
          status: 200,
        }),
    });
    assert.equal(afterBad?.revision, sampleSnapshot.revision);
  } finally {
    env.VITE_SELF_HOST_MODE = previousSelfHost;
    Object.defineProperty(globalThis, "window", { value: previousWindow, configurable: true });
  }
});
