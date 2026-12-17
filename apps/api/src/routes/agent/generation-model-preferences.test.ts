import { type AgentGenerationOverrides, getVideoModelConfig } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import {
  formatAgentModelPreferences,
  resolveAgentImageModel,
  resolveAgentVideoModel,
} from "./generation-model-preferences";

describe("agent generation model preferences", () => {
  it("lists actual ratio limits before planning a batch", () => {
    const prompt = formatAgentModelPreferences({ imageModelIds: ["seedream-5-lite"] });
    expect(prompt).toContain("seedream-5-lite aspect ratios:");
    expect(prompt).toContain("3:4");
    expect(prompt).not.toContain("4:5");
    expect(prompt).toContain("ask before changing");
  });
  it("accepts only requested models from the ordered allowlist", () => {
    const preferences: AgentGenerationOverrides = {
      imageModelId: "nano-banana-2",
      imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
      videoModelId: "kling-v3-pro",
      videoModelIds: ["seedance-2.0-fast", "seedance-2.0"],
    };

    expect(resolveAgentImageModel("midjourney-v8.2", preferences)).toBe("midjourney-v8.2");
    expect(() => resolveAgentImageModel("nano-banana-2", preferences)).toThrow(
      expect.objectContaining({ code: "MODEL_SELECTION_CONFLICT" }),
    );
    expect(resolveAgentVideoModel("seedance-2.0", preferences)).toBe("seedance-2.0");
    expect(() => resolveAgentVideoModel("kling-v3-pro", preferences)).toThrow(
      expect.objectContaining({ code: "MODEL_SELECTION_CONFLICT" }),
    );
  });

  it("falls back from the pool to singular preferences and automatic defaults", () => {
    expect(resolveAgentImageModel(undefined, { imageModelId: "midjourney-v8.2" })).toBe(
      "midjourney-v8.2",
    );
    expect(resolveAgentVideoModel(undefined, { videoModelId: "kling-v3-pro" })).toBe(
      "kling-v3-pro",
    );
    expect(() =>
      resolveAgentImageModel("gpt-image-2", {
        imageModelId: "midjourney-v8.2",
        imageModelIds: [],
      }),
    ).toThrow(expect.objectContaining({ code: "MODEL_SELECTION_CONFLICT" }));
    expect(resolveAgentImageModel("midjourney-v8.2")).toBe("midjourney-v8.2");
    expect(resolveAgentVideoModel("seedance-2.0")).toBe("seedance-2.0");
    expect(() => resolveAgentImageModel("made-up-model")).toThrow(
      expect.objectContaining({ code: "INVALID_GENERATION_MODEL" }),
    );
    expect(resolveAgentImageModel(undefined, { imageModelId: "future-image-model" })).toBe(
      "nano-banana-3",
    );
  });

  it("defaults automatic video generation to Seedance Fast without overriding user preferences", () => {
    const model = resolveAgentVideoModel(undefined);
    expect(model).toBe("seedance-2.0-fast");
    expect(getVideoModelConfig(model).supportedDurations).toContain(5);
    expect(
      resolveAgentVideoModel(undefined, { videoModelIds: ["veo-3.1-fast-generate-preview"] }),
    ).toBe("veo-3.1-fast-generate-preview");
  });

  it("formats ordered allowlists and keeps singular preference copy compatible", () => {
    const pooled = formatAgentModelPreferences({
      imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
      videoModelIds: ["seedance-2.0", "kling-v3-pro"],
    });
    expect(pooled).toContain("Allowed image models (ordered): gpt-image-2, midjourney-v8.2");
    expect(pooled).toContain("Allowed video models (ordered): seedance-2.0, kling-v3-pro");
    expect(pooled).toContain("generate_image.modelId may only use");
    expect(pooled).toContain("generate_video.modelId may only use");

    const singular = formatAgentModelPreferences({
      imageModelId: "nano-banana-2",
      videoModelId: "kling-v3-pro",
    });
    expect(singular).toContain("Image model: nano-banana-2");
    expect(singular).toContain("Video model: kling-v3-pro");
  });
});

it("defaults self-hosted Auto to a shared model without changing explicit selections", () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  try {
    expect(resolveAgentImageModel(undefined)).toBe("nano-banana-2");
    expect(resolveAgentImageModel("nano-banana-3")).toBe("nano-banana-3");
    expect(resolveAgentImageModel(undefined, { imageModelIds: ["seedream-4.5"] })).toBe(
      "seedream-4.5",
    );
  } finally {
    vi.unstubAllEnvs();
  }
});
