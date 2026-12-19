import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  getActivePricingTariffs,
  type PricingTariffSnapshot,
  quoteImageMicroUsd,
} from "@repo/shared";
import { env } from "../env";
import { installDomTestGlobals } from "./dom-test-setup";
import {
  refreshWebPricingTariffs,
  resetWebPricingTariffsClientForTests,
  usePricingTariffsBootstrap,
  useQuoteRuntime,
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

const dom = installDomTestGlobals();
const initialSelfHost = env.VITE_SELF_HOST_MODE;
after(() => {
  dom.restore();
  env.VITE_SELF_HOST_MODE = initialSelfHost;
});
afterEach(() => {
  env.VITE_SELF_HOST_MODE = false;
  resetWebPricingTariffsClientForTests();
});

test("fetches and caches tariffs inside browser and refreshes when forced", async () => {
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
  const first = await refreshWebPricingTariffs({ nowMs: 1_000, fetchImpl });
  assert.equal(first?.revision, sampleSnapshot.revision);
  assert.equal(getActivePricingTariffs()?.revision, sampleSnapshot.revision);
  assert.equal(calls, 1);

  await refreshWebPricingTariffs({ nowMs: 1_000 + WEB_PRICING_TARIFFS_TTL_MS - 1, fetchImpl });
  assert.equal(calls, 1);

  await refreshWebPricingTariffs({ force: true, nowMs: 2_000, fetchImpl });
  assert.equal(calls, 2);
});

test("skips fetching during self-host mode and preserves snapshot on invalid payload", async () => {
  let calls = 0;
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
});

test("forced refresh wins over an older poll and preserves the last valid snapshot on incomplete responses", async () => {
  let resolveOld!: (response: Response) => void;
  const old = new Promise<Response>((resolve) => {
    resolveOld = resolve;
  });
  const poll = refreshWebPricingTariffs({ fetchImpl: () => old });
  const fresh = { ...sampleSnapshot, revision: "000002-20261218T120000Z-bbbb2222" };
  const result = await refreshWebPricingTariffs({
    force: true,
    fetchImpl: async (_, init) => {
      assert.equal(init?.cache, "no-store");
      return Response.json({ success: true, data: { tariffs: fresh } });
    },
  });
  assert.equal(result?.revision, fresh.revision);
  resolveOld(Response.json({ success: true, data: { tariffs: sampleSnapshot } }));
  await poll;
  assert.equal(getActivePricingTariffs()?.revision, fresh.revision);
  await refreshWebPricingTariffs({
    force: true,
    fetchImpl: async () => Response.json({ success: true, data: {} }),
  });
  assert.equal(getActivePricingTariffs()?.revision, fresh.revision);
});

test("visible tabs poll, update prices at both promo boundaries and keep the original upload approval", async (t) => {
  const { act, renderHook } = await import("@testing-library/react");
  const { buildMarketingToolImageBody } = await import("./marketing-tool-client");
  const now = Date.parse(sampleSnapshot.updatedAt);
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now });
  let calls = 0;
  const tariffs = {
    ...sampleSnapshot,
    profiles: {
      "image-basic": {
        promo: {
          multiplier: 0.5,
          startsAt: new Date(now + 1000).toISOString(),
          endsAt: new Date(now + 2000).toISOString(),
        },
      },
    },
  };
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return Response.json({ success: true, data: { tariffs: calls === 1 ? tariffs : null } });
  });
  const { result, unmount } = renderHook(() => {
    usePricingTariffsBootstrap();
    const quoteRuntime = useQuoteRuntime();
    return {
      quoteRuntime,
      price: quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "1K" }).microUsd,
    };
  });
  async function tick(ms: number) {
    await act(async () => {
      t.mock.timers.tick(ms);
      await new Promise<void>((resolve) => setImmediate(resolve));
    });
  }
  try {
    await tick(0);
    assert.equal(calls, 1);
    const normal = result.current.price;
    await tick(1000);
    const discounted = result.current;
    assert.equal(discounted.price, normal / 2);
    await tick(1000);
    assert.equal(result.current.price, normal);
    assert.equal(calls, 1);
    const body = buildMarketingToolImageBody({
      toolSlug: "test",
      model: "nano-banana-2",
      quoteRuntime: discounted.quoteRuntime,
    });
    assert.equal(body.approvedMicroUsd, discounted.price);
    assert.ok(!("quoteRuntime" in body));
    await tick(WEB_PRICING_TARIFFS_TTL_MS - 2000);
    assert.equal(calls, 2);
    assert.equal(result.current.quoteRuntime.tariffs, null);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await tick(WEB_PRICING_TARIFFS_TTL_MS);
    assert.equal(calls, 2);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await tick(0);
    assert.equal(calls, 3);
  } finally {
    unmount();
  }
  await tick(WEB_PRICING_TARIFFS_TTL_MS);
  assert.equal(calls, 3);
});
