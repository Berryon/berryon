import {
  type PricingTariffSnapshot,
  quoteVideoMicroUsd,
  setActivePricingTariffs,
} from "@repo/shared";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { env } from "../env";
import { ApimartImageGenerationAdapter } from "../lib/apimart-image-adapter";
import { ApimartMidjourneyAdapter } from "../lib/apimart-midjourney-adapter";
import { ApimartAIService } from "./apimart-ai.service";

const EMPTY_RESULT = { images: [], totalDurationMs: 0 };
const originalApiKey = env.APIMART_API_KEY;

describe("ApimartAIService Midjourney routing", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    env.APIMART_API_KEY = "test-key";
  });

  afterAll(() => {
    env.APIMART_API_KEY = originalApiKey;
  });

  it("routes Midjourney models through the dedicated adapter", async () => {
    const genericGenerate = vi
      .spyOn(ApimartImageGenerationAdapter.prototype, "generateImages")
      .mockResolvedValue(EMPTY_RESULT);
    const midjourneyGenerate = vi
      .spyOn(ApimartMidjourneyAdapter.prototype, "generateImages")
      .mockResolvedValue(EMPTY_RESULT);
    const service = new ApimartAIService();

    await service.generateImages({ model: "midjourney-v8.2", prompt: "campaign" });

    expect(midjourneyGenerate).toHaveBeenCalledOnce();
    expect(genericGenerate).not.toHaveBeenCalled();
    expect(service.canExecuteModel("midjourney-v8.2")).toBe(true);
    expect(service.estimateMicroUsd({ model: "midjourney-v8.2", prompt: "campaign" })).toBe(82_560);
  });

  it("keeps generic APIMart image models on the existing adapter", async () => {
    const genericGenerate = vi
      .spyOn(ApimartImageGenerationAdapter.prototype, "generateImages")
      .mockResolvedValue(EMPTY_RESULT);
    const midjourneyGenerate = vi
      .spyOn(ApimartMidjourneyAdapter.prototype, "generateImages")
      .mockResolvedValue(EMPTY_RESULT);
    const service = new ApimartAIService();

    await service.generateImages({ model: "nano-banana-2", prompt: "campaign" });

    expect(genericGenerate).toHaveBeenCalledOnce();
    expect(midjourneyGenerate).not.toHaveBeenCalled();
  });

  describe("catalog video permissions", () => {
    const catalogModel: NonNullable<PricingTariffSnapshot["videoModels"]>[number] = {
      id: "catalog-seedance-3.0",
      name: "Seedance 3.0",
      adapter: "apimart-seedance-text-v1",
      upstreamModel: "seedance-3.0",
      durations: [4, 5, 8],
      defaultDuration: 8,
      aspectRatios: ["auto", "16:9"],
      defaultResolution: "720p",
      rates: { "480p": 100_000, "720p": 200_000 },
    };
    const snapshot: PricingTariffSnapshot = {
      schemaVersion: 1,
      revision: "000004-20261219T130000Z-catalog1",
      updatedAt: "2026-12-19T13:00:00Z",
      profiles: {},
      videoModels: [catalogModel],
    };
    afterEach(() => setActivePricingTariffs(null));

    it("executes active catalog models on APIMart and prices them from the ticket", () => {
      setActivePricingTariffs(snapshot);
      const service = new ApimartAIService();

      expect(service.canExecuteModel(catalogModel.id)).toBe(true);
      expect(
        service.estimateVideoMicroUsd({
          model: catalogModel.id,
          prompt: "A harbor",
          duration: 8,
          resolution: "720p",
        }),
      ).toBe(
        quoteVideoMicroUsd({ modelId: catalogModel.id, duration: 8, resolution: "720p" }).microUsd,
      );
      expect(service.estimateVideoMicroUsd({ model: catalogModel.id, prompt: "A harbor" })).toBe(
        quoteVideoMicroUsd({ modelId: catalogModel.id }).microUsd,
      );
    });

    it("rejects paused, delisted, and malformed catalog models", () => {
      const service = new ApimartAIService();
      setActivePricingTariffs({ ...snapshot, pausedModels: ["apimart/seedance-3.0"] });
      expect(service.canExecuteModel(catalogModel.id)).toBe(false);
      setActivePricingTariffs({ ...snapshot, videoModels: [] });
      expect(service.canExecuteModel(catalogModel.id)).toBe(false);
      setActivePricingTariffs({
        ...snapshot,
        videoModels: [{ ...catalogModel, adapter: "other" as never }],
      });
      expect(service.canExecuteModel(catalogModel.id)).toBe(false);
    });
  });
});
