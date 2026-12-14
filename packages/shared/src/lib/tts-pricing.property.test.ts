import fc from "fast-check";
import { expect, it } from "vitest";
import { applyUsageMarkupMicroUsd, supplierMicroUsdFromCharge } from "../config/pricing";
import { TTS_MODELS } from "../schemas/tts";
import {
  quoteTtsMicroUsd,
  TTS_MIN_SUPPLIER_MICRO_USD,
  TTS_SUPPLIER_MICRO_USD_PER_CHAR,
} from "./tts-pricing";

const model = fc.constantFrom(...TTS_MODELS);
const length = fc.integer({ min: -100, max: 12_000 });

it("clamps lengths and preserves the exact supplier floor and 20% markup", () => {
  fc.assert(
    fc.property(model, fc.oneof(length, fc.double()), ({ id, maxText }, textLength) => {
      const q = quoteTtsMicroUsd({ modelId: id, textLength });
      const count = Number.isFinite(textLength)
        ? Math.max(0, Math.min(maxText, Math.trunc(textLength)))
        : 0;
      expect(q.charCount).toBe(count);
      expect(q.supplierMicroUsd).toBe(
        count === 0
          ? 0
          : Math.max(TTS_MIN_SUPPLIER_MICRO_USD, count * TTS_SUPPLIER_MICRO_USD_PER_CHAR[id]),
      );
      expect([q.microUsd, q.supplierMicroUsd, q.charCount].every(Number.isSafeInteger)).toBe(true);
      expect(q.microUsd * 5).toBe(q.supplierMicroUsd * 6);
      expect(q.microUsd).toBe(applyUsageMarkupMicroUsd(q.supplierMicroUsd));
      expect(supplierMicroUsdFromCharge(q.microUsd)).toBe(q.supplierMicroUsd);
    }),
    { numRuns: 2000 },
  );
});

it("never discounts a longer script or a higher per-character rate", () => {
  fc.assert(
    fc.property(model, model, length, length, (a, b, x, y) => {
      const short = quoteTtsMicroUsd({ modelId: a.id, textLength: Math.min(x, y) });
      const long = quoteTtsMicroUsd({ modelId: a.id, textLength: Math.max(x, y) });
      expect(long.microUsd).toBeGreaterThanOrEqual(short.microUsd);
      const textLength = Math.min(x, a.maxText, b.maxText);
      const first = quoteTtsMicroUsd({ modelId: a.id, textLength });
      const second = quoteTtsMicroUsd({ modelId: b.id, textLength });
      if (first.supplierPerCharMicroUsd === second.supplierPerCharMicroUsd)
        expect(first.microUsd).toBe(second.microUsd);
      else
        expect(
          (first.supplierPerCharMicroUsd - second.supplierPerCharMicroUsd) *
            (first.microUsd - second.microUsd),
        ).toBeGreaterThanOrEqual(0);
    }),
    { numRuns: 2000 },
  );
});
