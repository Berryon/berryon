import { describe, expect, it } from "vitest";
import {
  CHINA_PUBLIC_HOLIDAYS,
  chargedMicroUsdFromSupplierNanoUsd,
  deepSeekBillableTokens,
  isDeepSeekPeakTime,
  nanoUsdToMicroUsd,
  priceDeepSeekCall,
  priceDeepSeekWebRequests,
  resolveDeepSeekPricedModel,
} from "./agent-pricing";

const MILLION = 1_000_000;
// Tuesday 2026-12-08
const PEAK = new Date("2026-12-08T02:30:00Z");
const OFF_PEAK = new Date("2026-12-08T12:00:00Z");

function microUsd(price: { nanoUsd: number }) {
  return price.nanoUsd / 1_000;
}

describe("isDeepSeekPeakTime", () => {
  it("is peak 01:00–04:00 and 06:00–10:00 UTC on weekdays", () => {
    expect(isDeepSeekPeakTime(new Date("2026-12-08T01:00:00Z"))).toBe(true);
    expect(isDeepSeekPeakTime(new Date("2026-12-08T03:59:59Z"))).toBe(true);
    expect(isDeepSeekPeakTime(new Date("2026-12-08T04:00:00Z"))).toBe(false);
    expect(isDeepSeekPeakTime(new Date("2026-12-08T05:30:00Z"))).toBe(false);
    expect(isDeepSeekPeakTime(new Date("2026-12-08T06:00:00Z"))).toBe(true);
    expect(isDeepSeekPeakTime(new Date("2026-12-08T09:59:59Z"))).toBe(true);
    expect(isDeepSeekPeakTime(new Date("2026-12-08T10:00:00Z"))).toBe(false);
    expect(isDeepSeekPeakTime(new Date("2026-12-08T00:59:59Z"))).toBe(false);
  });

  it("is off-peak all weekend", () => {
    expect(isDeepSeekPeakTime(new Date("2026-12-12T02:00:00Z"))).toBe(false); // Saturday
    expect(isDeepSeekPeakTime(new Date("2026-12-13T07:00:00Z"))).toBe(false); // Sunday
  });

  it("is off-peak on Chinese public holidays that fall on weekdays", () => {
    // National Day, Thursday 2026-10-01; Spring Festival, Monday 2027-02-08.
    expect(isDeepSeekPeakTime(new Date("2026-10-01T02:00:00Z"))).toBe(false);
    expect(isDeepSeekPeakTime(new Date("2027-02-08T07:00:00Z"))).toBe(false);
    // The weekday after the National Day holiday is peak again.
    expect(isDeepSeekPeakTime(new Date("2026-10-08T02:00:00Z"))).toBe(true);
  });

  it("lists every day of the 2026 and 2027 holiday periods", () => {
    // 3 + 9 + 3 + 5 + 3 + 3 + 7 days in 2026; 3 + 9 + 3 + 5 + 1 + 1 + 7 in 2027.
    expect([...CHINA_PUBLIC_HOLIDAYS].filter((day) => day.startsWith("2026"))).toHaveLength(33);
    expect([...CHINA_PUBLIC_HOLIDAYS].filter((day) => day.startsWith("2027"))).toHaveLength(29);
  });
});

describe("priceDeepSeekCall", () => {
  it("prices cache hits, cache misses and output separately at off-peak rates", () => {
    const price = priceDeepSeekCall({
      provider: "deepseek",
      model: "deepseek-flash",
      at: OFF_PEAK,
      usage: {
        inputTokens: 3 * MILLION,
        cacheReadInputTokens: 2 * MILLION,
        cacheMissInputTokens: MILLION,
        outputTokens: MILLION,
      },
    });
    // 2M × $0.003 + 1M × $0.15 + 1M × $0.6
    expect(microUsd(price)).toBe(6_000 + 150_000 + 600_000);
    expect(price).toMatchObject({ pricedModel: "deepseek-flash", peak: false });
  });

  it("doubles the rates at peak", () => {
    const usage = { cacheReadInputTokens: 1_000, cacheMissInputTokens: 2_000, outputTokens: 500 };
    const offPeak = priceDeepSeekCall({ model: "deepseek-flash", at: OFF_PEAK, usage });
    const peak = priceDeepSeekCall({ model: "deepseek-flash", at: PEAK, usage });
    // 1,000 × 0.003 + 2,000 × 0.15 + 500 × 0.6 micro-USD
    expect(microUsd(offPeak)).toBe(3 + 300 + 300);
    expect(microUsd(peak)).toBe(2 * microUsd(offPeak));
    expect(peak.peak).toBe(true);
  });

  it("prices deepseek-v4-pro at its own rates", () => {
    const usage = {
      cacheReadInputTokens: MILLION,
      cacheMissInputTokens: MILLION,
      outputTokens: MILLION,
    };
    expect(microUsd(priceDeepSeekCall({ model: "deepseek-v4-pro", at: OFF_PEAK, usage }))).toBe(
      22_000 + 660_000 + 1_980_000,
    );
    expect(microUsd(priceDeepSeekCall({ model: "deepseek-v4-pro", at: PEAK, usage }))).toBe(
      44_000 + 1_320_000 + 3_960_000,
    );
  });

  it("treats input without a cache split as cache misses", () => {
    const price = priceDeepSeekCall({
      model: "deepseek-flash",
      at: OFF_PEAK,
      usage: { inputTokens: 10_000, outputTokens: 0 },
    });
    expect(price.cacheMissInputTokens).toBe(10_000);
    expect(microUsd(price)).toBe(1_500);
  });

  it("does not add reasoning tokens on top of output tokens", () => {
    const price = priceDeepSeekCall({
      model: "deepseek-flash",
      at: OFF_PEAK,
      usage: { outputTokens: 1_000, reasoningTokens: 800 },
    });
    expect(microUsd(price)).toBe(600);
  });

  it("bills an unknown model at the most expensive known rate", () => {
    const usage = {
      cacheReadInputTokens: MILLION,
      cacheMissInputTokens: MILLION,
      outputTokens: MILLION,
    };
    const unknown = priceDeepSeekCall({ model: "deepseek-next", at: OFF_PEAK, usage });
    expect(unknown.pricedModel).toBeNull();
    expect(microUsd(unknown)).toBe(44_000 + 1_320_000 + 3_960_000);
    expect(
      microUsd(
        priceDeepSeekCall({ provider: "openai", model: "deepseek-flash", at: OFF_PEAK, usage }),
      ),
    ).toBe(microUsd(unknown));
    expect(microUsd(priceDeepSeekCall({ model: null, at: OFF_PEAK, usage }))).toBe(
      microUsd(unknown),
    );
  });
});

describe("helpers", () => {
  it("maps persisted model ids to price table entries", () => {
    expect(resolveDeepSeekPricedModel("deepseek", "deepseek-flash")).toBe("deepseek-flash");
    expect(resolveDeepSeekPricedModel(undefined, "DeepSeek-V4-Flash")).toBe("deepseek-flash");
    expect(resolveDeepSeekPricedModel("deepseek", "deepseek-v4-pro")).toBe("deepseek-v4-pro");
    expect(resolveDeepSeekPricedModel("deepseek", "deepseek-chat")).toBeNull();
  });

  it("charges $0.00075 per standalone web request", () => {
    expect(priceDeepSeekWebRequests(2, OFF_PEAK)).toBe(1_500_000);
    expect(nanoUsdToMicroUsd(priceDeepSeekWebRequests(1, PEAK))).toBe(750);
  });

  it("rounds only the total to whole micro-USD", () => {
    expect(nanoUsdToMicroUsd(1_499)).toBe(1);
    expect(nanoUsdToMicroUsd(1_500)).toBe(2);
    expect(nanoUsdToMicroUsd(0)).toBe(0);
  });

  it("ignores negative or missing counts", () => {
    expect(deepSeekBillableTokens({ inputTokens: -5, outputTokens: undefined })).toEqual({
      cacheHitInputTokens: 0,
      cacheMissInputTokens: 0,
      outputTokens: 0,
    });
    expect(deepSeekBillableTokens(null).outputTokens).toBe(0);
  });
});

describe("Agent usage margin", () => {
  it("charges the DeepSeek cost plus 20%, rounded once to whole micro-USD", () => {
    expect(chargedMicroUsdFromSupplierNanoUsd(1_000_000)).toBe(1_200);
    expect(chargedMicroUsdFromSupplierNanoUsd(1_249)).toBe(1);
    expect(chargedMicroUsdFromSupplierNanoUsd(1_250)).toBe(2);
    expect(chargedMicroUsdFromSupplierNanoUsd(0)).toBe(0);
  });
});
