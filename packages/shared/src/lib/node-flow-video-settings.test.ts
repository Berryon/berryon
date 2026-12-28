import { expect, it } from "vitest";
import { resolveNodeFlowVideoGeneration } from "./node-flow-video-settings";

it("resolves a single frame for a video", () => {
  const url = "https://img.berryon.ai/frame.png";
  expect(
    resolveNodeFlowVideoGeneration({ draft: { count: 1, prompt: "scene" } }, [
      { nodeId: "source", media: { id: "a", url } },
    ]).input,
  ).toMatchObject({ startImage: url, videoInputMode: "first-frame" });
});
