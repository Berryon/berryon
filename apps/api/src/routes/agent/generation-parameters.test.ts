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
