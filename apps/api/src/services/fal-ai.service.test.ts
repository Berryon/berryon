import { describe, expect, it, vi } from "vitest";

vi.mock("../env", () => ({
  env: {
    FAL_KEY: "test-fal-key",
  },
}));

import { FalAIService } from "./fal-ai.service";

describe("FalAIService", () => {
  it("reports Happy Horse executable when fal is configured", () => {
    const service = new FalAIService();

    expect(service.canExecuteModel("kling-v3-pro")).toBe(true);
    expect(service.canExecuteModel("happy-horse")).toBe(true);
  });
});
