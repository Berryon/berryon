import { afterEach, describe, expect, it, vi } from "vitest";
import { describeStudioGeneration, ownerVisiblePrompt } from "./generation-detail";

const metadata = { marketingTool: { toolSlug: "model-generator" } };
const local = "http://localhost:8080/media";
const photo = `${local}/generation-results/t/a/0`;
const legacy = "https://img.berryon.art/users/owner/a.png";

afterEach(() => vi.unstubAllEnvs());

describe("Studio remix details", () => {
  it("uses the display prompt and keeps only durable media from configured storage", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_PUBLIC_URL", local);
    const generation = describeStudioGeneration({
      type: "image_generate",
      requestPayload: {
        metadata: { ...metadata, displayPrompt: "user prompt" },
        operation: "generate",
        payload: {
          prompt: "expanded prompt",
          aspectRatio: "4:5",
          imageSize: "2K",
          quality: "high",
          numberOfImages: 2,
          width: 800,
          height: 1000,
          background: "transparent",
          midjourneyOptions: { raw: true },
          referenceImages: [
            photo,
            legacy,
            photo.replace("8080", "9999"),
            photo.replace("/media/", "/api/"),
            "data:image/png;base64,x",
            `${legacy}?token=x`,
          ],
        },
      },
    });
    expect(generation).toEqual({
      kind: "image",
      remixable: true,
      prompt: "user prompt",
      aspectRatio: "4:5",
      imageSize: "2K",
      quality: "high",
      numberOfImages: 2,
      width: 800,
      height: 1000,
      background: "transparent",
      midjourneyOptions: { raw: true },
      longImage: null,
      referenceImages: [photo, legacy],
      missingReferences: 4,
    });
  });

  it("recovers positional video frames and pairs timed references without reindexing", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_PUBLIC_URL", local);
    const clip = `${local}/users/u/clip.mp4`;
    const audio = `${local}/users/u/audio.wav`;
    expect(
      describeStudioGeneration({
        type: "video_generate",
        requestPayload: {
          operation: "video_generate",
          metadata,
          payload: {
            prompt: "a wave",
            videoInputMode: "start-end",
            duration: 5,
            resolution: "720p",
            generateAudio: false,
            aspectRatio: "16:9",
            referenceImages: [photo, legacy, legacy],
            referenceVideos: ["https://example.com/v", clip],
            referenceVideoSeconds: [2, 4],
            referenceAudios: [audio, audio],
            referenceAudioSeconds: [3, 0],
          },
        },
      }),
    ).toEqual({
      kind: "video",
      remixable: true,
      prompt: "a wave",
      inputMode: "start-end",
      duration: 5,
      resolution: "720p",
      generateAudio: false,
      aspectRatio: "16:9",
      startImage: photo,
      endImage: legacy,
      referenceImages: [legacy],
      referenceVideos: [{ url: clip, durationSeconds: 4 }],
      referenceAudios: [{ url: audio, durationSeconds: 3 }],
      missingReferences: 2,
    });
  });

  it("accepts path-style development storage for upscales only in self-host mode", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:43117");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
    vi.stubEnv("S3_BUCKET_NAME", "dev");
    const sourceImage = "http://127.0.0.1:43117/dev/assets/ref.png";
    const task = {
      type: "image_generate",
      requestPayload: {
        operation: "upscale",
        payload: { imageData: sourceImage, upscaleFactor: "x4" },
      },
    };
    expect(describeStudioGeneration(task)).toEqual({ kind: "upscale", sourceImage, factor: 4 });
    vi.stubEnv("SELF_HOST_MODE", "false");
    expect(describeStudioGeneration(task)).toEqual({
      kind: "upscale",
      sourceImage: null,
      factor: 4,
    });
  });

  it("withholds tool prompts and ignores unrelated operations", () => {
    for (const marketingTool of [
      { toolSlug: "ai-age-filter" },
      { toolSlug: "model-generator", promptSlug: "internal" },
    ]) {
      const requestPayload = {
        operation: "generate",
        metadata: { marketingTool },
        payload: { prompt: "expanded" },
      };
      expect(describeStudioGeneration({ type: "image_generate", requestPayload })).toMatchObject({
        prompt: null,
        remixable: false,
      });
    }
    expect(
      describeStudioGeneration({
        type: "image_generate",
        requestPayload: { operation: "bg_remove" },
      }),
    ).toBeNull();
  });

  it("shows the owner their own words instead of a tool's prompt", () => {
    const saved = "Turn the photo into a wax crayon drawing with twelve strict rules";
    const visible = (metadata: unknown) => ownerVisiblePrompt({ metadata }, saved);
    const marketingTool = { toolSlug: "photo-to-crayon" };
    expect(visible({ marketingTool })).toBe("Photo to crayon");
    expect(visible({ marketingTool, displayPrompt: "softer colours" })).toBe("softer colours");
    expect(visible({ marketingTool: { toolSlug: "model-generator" } })).toBe(saved);
    expect(visible(undefined)).toBe(saved);
  });
});
