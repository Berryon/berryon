/**
 * Guards 163e2f86e, 68cb6c6ee, 81d144ae3, 186ee1cb9, a14b86fe3, dce9134e0 and 841533d79.
 * For every priced model/request, charge is a positive safe integer covering the supplier and
 * maps back to its cost exactly. Image charges scale with count; decomposition settlements stay within reservation.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { IMAGE_MODEL_PRICING_MAP, VIDEO_MODEL_PRICING_MAP } from "../config/model-pricing-map";
import { IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY } from "../config/model-registry";
import { supplierMicroUsdFromCharge } from "../config/pricing";
import {
  type AIModel,
  aspectRatioSchema,
  type BuiltInVideoModel,
  imageQualitySchema,
  imageSizeSchema,
  type VideoModel,
  videoResolutionSchema,
} from "../schemas/ai-image";
import { TTS_MODELS } from "../schemas/tts";
import { NANO_BANANA_3_DECOMPOSE_MAX_LAYERS } from "./nano-banana-3";
import {
  type PriceQuote,
  quoteImageMicroUsd,
  quoteLayerizeMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
  quoteVideoMicroUsd,
  SEEDREAM_LAYERIZE_MAX_LAYERS,
} from "./quote";
import { quoteTtsMicroUsd } from "./tts-pricing";

const imageModels = Object.keys(IMAGE_MODEL_PRICING_MAP) as AIModel[];
const videoModels = Object.keys(VIDEO_MODEL_PRICING_MAP) as VideoModel[];

const imageRequest = fc.constantFrom(...imageModels).chain((modelId) =>
  fc.record({
    modelId: fc.constant(modelId),
    imageSize: fc.option(fc.constantFrom(...imageSizeSchema.options), { nil: undefined }),
    quality: fc.option(fc.constantFrom(...imageQualitySchema.options), { nil: undefined }),
    aspectRatio: fc.option(fc.constantFrom(...aspectRatioSchema.options), { nil: undefined }),
    width: fc.option(fc.integer({ min: 64, max: 8192 }), { nil: undefined }),
    height: fc.option(fc.integer({ min: 64, max: 8192 }), { nil: undefined }),
    referenceImageCount: fc.option(
      fc.integer({ min: 0, max: IMAGE_MODEL_REGISTRY[modelId].maxReferenceImages ?? 16 }),
      { nil: undefined },
    ),
  }),
);

const videoRequest = fc.record({
  modelId: fc.constantFrom(...videoModels),
  resolution: fc.option(fc.constantFrom(...videoResolutionSchema.options), { nil: undefined }),
  duration: fc.option(fc.integer({ min: 1, max: 20 }), { nil: undefined }),
});

function expectBillable(quote: Pick<PriceQuote, "microUsd" | "supplierMicroUsd">) {
  expect(Number.isSafeInteger(quote.microUsd)).toBe(true);
  expect(Number.isSafeInteger(quote.supplierMicroUsd)).toBe(true);
  expect(quote.supplierMicroUsd).toBeGreaterThan(0);
  expect(quote.microUsd).toBeGreaterThanOrEqual(quote.supplierMicroUsd);
  // Receipts and refunds recover the supplier cost from the charge.
  expect(supplierMicroUsdFromCharge(quote.microUsd)).toBe(quote.supplierMicroUsd);
}

describe("pricing quote properties", () => {
  it("applies the same receipt invariants to every valid voiceover", () => {
    const script = fc
      .constantFrom(...TTS_MODELS)
      .chain(({ id, maxText }) =>
        fc.record({ modelId: fc.constant(id), textLength: fc.integer({ min: 1, max: maxText }) }),
      );
    fc.assert(
      fc.property(script, (input) => expectBillable(quoteTtsMicroUsd(input))),
      { numRuns: 2000 },
    );
  });

  it("bills every image request a positive whole micro-USD amount that covers the supplier", () => {
    fc.assert(
      fc.property(imageRequest, (request) => {
        expectBillable(quoteImageMicroUsd(request));
      }),
      { numRuns: 2000 },
    );
  });

  it("bills n images exactly n times the supplier cost of one", () => {
    fc.assert(
      fc.property(imageRequest, fc.integer({ min: 1, max: 8 }), (request, requested) => {
        // A model returns at most `maxImages`; the request schema rejects more.
        const count = Math.min(requested, IMAGE_MODEL_REGISTRY[request.modelId].maxImages);
        const one = quoteImageMicroUsd({ ...request, numberOfImages: 1 });
        const many = quoteImageMicroUsd({ ...request, numberOfImages: count });
        expect(many.supplierMicroUsd).toBe(one.supplierMicroUsd * count);
      }),
      { numRuns: 1000 },
    );
  });

  it("bills every video request a positive whole micro-USD amount that covers the supplier", () => {
    fc.assert(
      fc.property(videoRequest, (request) => {
        expectBillable(quoteVideoMicroUsd(request));
      }),
      { numRuns: 2000 },
    );
  });

  it("never bills a longer video less than a shorter one at the same model and resolution", () => {
    // Durations and resolutions a model supports; the API rejects anything else before pricing.
    const supportedPair = fc.constantFrom(...videoModels).chain((modelId) => {
      const model = VIDEO_MODEL_REGISTRY[modelId as BuiltInVideoModel];
      const duration = fc.constantFrom(...model.supportedDurations);
      return fc.record({
        modelId: fc.constant(modelId),
        resolution: fc.option(
          fc.constantFrom(...(model.supportedResolutions ?? videoResolutionSchema.options)),
          { nil: undefined },
        ),
        durations: fc.tuple(duration, duration),
      });
    });
    fc.assert(
      fc.property(supportedPair, ({ modelId, resolution, durations: [a, b] }) => {
        const [shorter, longer] = a <= b ? [a, b] : [b, a];
        const short = quoteVideoMicroUsd({ modelId, resolution, duration: shorter });
        const long = quoteVideoMicroUsd({ modelId, resolution, duration: longer });
        expect(long.supplierMicroUsd).toBeGreaterThanOrEqual(short.supplierMicroUsd);
      }),
      { numRuns: 2000 },
    );
  });

  describe.each([
    ["Seedream layerize", quoteLayerizeMicroUsd, SEEDREAM_LAYERIZE_MAX_LAYERS],
    [
      "Nano Banana 3 decompose",
      quoteNanoBanana3DecomposeMicroUsd,
      NANO_BANANA_3_DECOMPOSE_MAX_LAYERS,
    ],
  ] as const)("%s", (_name, quote, maxLayers) => {
    const mode = fc.option(fc.constantFrom("fast", "quality"), { nil: undefined });

    it("never settles a returned layer count above the reservation", () => {
      fc.assert(
        fc.property(mode, fc.integer({ min: -5, max: maxLayers * 3 }), (m, layerCount) => {
          const reserved = quote({ mode: m });
          const settled = quote({ mode: m, layerCount });
          expectBillable(settled);
          expect(settled.microUsd).toBeLessThanOrEqual(reserved.microUsd);
        }),
      );
    });

    it("charges more for more returned layers", () => {
      fc.assert(
        fc.property(
          mode,
          fc.integer({ min: 1, max: maxLayers }),
          fc.integer({ min: 1, max: maxLayers }),
          (m, a, b) => {
            const [fewer, more] = a <= b ? [a, b] : [b, a];
            expect(quote({ mode: m, layerCount: more }).microUsd).toBeGreaterThanOrEqual(
              quote({ mode: m, layerCount: fewer }).microUsd,
            );
          },
        ),
      );
    });
  });
});
