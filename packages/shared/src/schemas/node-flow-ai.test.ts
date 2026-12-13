import { afterEach, describe, expect, it, vi } from "vitest";
import { flowTextGenerateRequestSchema } from "./node-flow-ai";

const request = { projectId: "project", instruction: "Describe the images" };
const images = Array.from({ length: 4 }, (_, i) => `https://cdn.berryon.ai/assets/${i}.png`);

afterEach(() => vi.unstubAllEnvs());

describe("flowTextGenerateRequestSchema upstreamImages", () => {
  it("defaults to an empty list for existing text requests", () => {
    expect(flowTextGenerateRequestSchema.parse(request).upstreamImages).toEqual([]);
  });

  it("accepts four ordered references and rejects a fifth", () => {
    expect(
      flowTextGenerateRequestSchema.parse({ ...request, upstreamImages: images }).upstreamImages,
    ).toEqual(images);
    expect(
      flowTextGenerateRequestSchema.safeParse({
        ...request,
        upstreamImages: [...images, "https://cdn.berryon.ai/assets/4.png"],
      }).success,
    ).toBe(false);
  });

  it("accepts HTTP media on self-host", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    const upstreamImages = ["http://localhost:8080/media/assets/a.png"];
    expect(
      flowTextGenerateRequestSchema.parse({ ...request, upstreamImages }).upstreamImages,
    ).toEqual(upstreamImages);
  });

  it.each([
    "data:image/png;base64,AA==",
    "javascript:alert(1)",
    "file:///tmp/image.png",
    "https://user:secret@cdn.berryon.ai/assets/a.png",
  ])("rejects %s even on self-host", (url) => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    expect(
      flowTextGenerateRequestSchema.safeParse({ ...request, upstreamImages: [url] }).success,
    ).toBe(false);
  });
});
