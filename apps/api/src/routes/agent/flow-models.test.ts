import { afterEach, describe, expect, it, vi } from "vitest";
import { describeFlowModels } from "./flow-models";

afterEach(() => vi.unstubAllEnvs());

describe("describeFlowModels", () => {
  it.each(["image", "video"] as const)(
    "prices every %s model with exact ids and limits",
    (type) => {
      const models = describeFlowModels(type);
      expect(models.length).toBeGreaterThan(5);
      expect(new Set(models.map((model) => model.id)).size).toBe(models.length);
      for (const model of models) {
        expect(model.aspectRatios.length).toBeGreaterThan(0);
        expect(model.fromUsd, model.id).toBeGreaterThan(0);
      }
    },
  );

  it("offers vertical formats on models that take custom dimensions", () => {
    const flare = describeFlowModels("image").find((model) => model.id === "gpt-image-2.5-flare");
    expect(flare?.aspectRatios).toContain("9:16");
  });

  it("omits prices on self-host", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    expect(describeFlowModels("image").every((model) => !("fromUsd" in model))).toBe(true);
  });
});
