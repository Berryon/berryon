import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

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
});
