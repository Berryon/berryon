import { describe, expect, it } from "vitest";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { resolveAgentImageParameters } from "./generation-parameters";

describe("agent image parameters for Kling long image", () => {
  it("keeps 1K and 2K and drops aspect ratio, width, and batch count", () => {
    expect(
      resolveAgentImageParameters("kling-v4-long-image", {
        imageSize: "2K",
        aspectRatio: "1:1",
        numberOfImages: 1,
      }),
    ).toEqual({ aspectRatio: "1:1", numberOfImages: 1, imageSize: "2K" });
  });

  it("rejects 4K, custom dimensions, aspect ratio, and multiple images", () => {
    expect(() => resolveAgentImageParameters("kling-v4-long-image", { imageSize: "4K" })).toThrow(
      GenerationTaskSubmissionError,
    );
    expect(() =>
      resolveAgentImageParameters("kling-v4-long-image", { width: 1024, height: 4096 }),
    ).toThrow(/width or height/);
    expect(() =>
      resolveAgentImageParameters("kling-v4-long-image", { aspectRatio: "9:16" }),
    ).toThrow(/aspect ratio/);
    expect(() => resolveAgentImageParameters("kling-v4-long-image", { numberOfImages: 2 })).toThrow(
      /one image/,
    );
  });
});

it("preserves implicit provider defaults and rejects an explicitly incompatible batch size", () => {
  expect(resolveAgentImageParameters("midjourney-v8.2", {}).numberOfImages).toBe(4);
  expect(() => resolveAgentImageParameters("midjourney-v8.2", { numberOfImages: 1 })).toThrow(
    /always delivers 4/,
  );
  expect(resolveAgentImageParameters("midjourney-v8.2", { numberOfImages: 4 }).numberOfImages).toBe(
    4,
  );
  expect(resolveAgentImageParameters("gpt-image-2.6-flare", {}).numberOfImages).toBe(1);
  expect(
    resolveAgentImageParameters("gpt-image-2.6-flare", { numberOfImages: 3 }).numberOfImages,
  ).toBe(3);
  expect(() => resolveAgentImageParameters("nano-banana-2", { numberOfImages: 3 })).toThrow(
    /at most 1/,
  );
});
