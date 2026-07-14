import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../env", () => ({
  env: {
    APIMART_API_KEY: "test-key",
    APIMART_BASE_URL: "https://api.apimart.ai",
  },
}));

import { ApimartImageGenerationAdapter } from "../lib/apimart-image-adapter";
import { ApimartMidjourneyAdapter } from "../lib/apimart-midjourney-adapter";
import { ApimartAIService } from "./apimart-ai.service";

const EMPTY_RESULT = { images: [], totalDurationMs: 0 };

describe("ApimartAIService Midjourney routing", () => {
  beforeEach(() => vi.restoreAllMocks());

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
    expect(service.estimateCredits({ model: "midjourney-v8.2", prompt: "campaign" })).toBe(8);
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
