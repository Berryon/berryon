import { describe, expect, it } from "vitest";
import {
  buildFalVideoEditRequest,
  buildFalVideoRequest,
  FAL_VIDEO_EDIT_MAP,
  FAL_VIDEO_I2V_MAP,
  FAL_VIDEO_R2V_MAP,
  FAL_VIDEO_T2V_MAP,
  resolveVideoToUrl,
} from "./fal-ai-utils";

describe("buildFalVideoRequest", () => {
  it("contains Happy Horse video endpoints for all supported modes", () => {
    expect(FAL_VIDEO_T2V_MAP["happy-horse"]).toBe("alibaba/happy-horse/text-to-video");
    expect(FAL_VIDEO_I2V_MAP["happy-horse"]).toBe("alibaba/happy-horse/image-to-video");
    expect(FAL_VIDEO_R2V_MAP["happy-horse"]).toBe("alibaba/happy-horse/reference-to-video");
    expect(FAL_VIDEO_EDIT_MAP["happy-horse"]).toBe("alibaba/happy-horse/video-edit");
  });

  it("contains Seedance 2.0 endpoints for all supported generation modes", () => {
    expect(FAL_VIDEO_T2V_MAP["seedance-2.0"]).toBe("bytedance/seedance-2.0/text-to-video");
    expect(FAL_VIDEO_I2V_MAP["seedance-2.0"]).toBe("bytedance/seedance-2.0/image-to-video");
    expect(FAL_VIDEO_R2V_MAP["seedance-2.0"]).toBe("bytedance/seedance-2.0/reference-to-video");
    expect(FAL_VIDEO_T2V_MAP["seedance-2.0-fast"]).toBe(
      "bytedance/seedance-2.0/fast/text-to-video",
    );
    expect(FAL_VIDEO_I2V_MAP["seedance-2.0-fast"]).toBe(
      "bytedance/seedance-2.0/fast/image-to-video",
    );
    expect(FAL_VIDEO_R2V_MAP["seedance-2.0-fast"]).toBe(
      "bytedance/seedance-2.0/fast/reference-to-video",
    );
  });

  it("uses referenceImages[0] for existing fal image-to-video models", () => {
    const result = buildFalVideoRequest({
      prompt: "make it move",
      model: "kling-v3-pro",
      aspectRatio: "16:9",
      duration: 5,
      referenceImageUrl: "https://example.com/start.png",
    });

    expect(result).toEqual({
      endpoint: "fal-ai/kling-video/v3/pro/image-to-video",
      mode: "image-to-video",
      input: {
        prompt: "make it move",
        duration: "5",
        aspect_ratio: "16:9",
        start_image_url: "https://example.com/start.png",
      },
    });
  });

  it("includes default Happy Horse resolution for text-to-video requests", () => {
    const result = buildFalVideoRequest({
      prompt: "cinematic motion",
      model: "happy-horse",
      aspectRatio: "16:9",
      duration: 5,
    });

    expect(result).toEqual({
      endpoint: "alibaba/happy-horse/text-to-video",
      mode: "text-to-video",
      input: {
        prompt: "cinematic motion",
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "720p",
      },
    });
  });

  it("coerces Happy Horse string duration to a number at the provider boundary", () => {
    const result = buildFalVideoRequest({
      prompt: "cinematic motion",
      model: "happy-horse",
      aspectRatio: "9:16",
      duration: "3" as unknown as number,
      resolution: "720p",
    });

    expect(result.input.duration).toBe(3);
  });

  it("uses Happy Horse image-to-video with image_url for one reference", () => {
    const result = buildFalVideoRequest({
      prompt: "animate the still",
      model: "happy-horse",
      referenceImageUrls: ["https://example.com/ref-1.png"],
      resolution: "720p",
    });

    expect(result).toEqual({
      endpoint: "alibaba/happy-horse/image-to-video",
      mode: "image-to-video",
      input: {
        prompt: "animate the still",
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "720p",
        image_url: "https://example.com/ref-1.png",
      },
    });
  });

  it("uses Happy Horse reference-to-video with image_urls for two references", () => {
    const result = buildFalVideoRequest({
      prompt: "combine references",
      model: "happy-horse",
      referenceImageUrls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
    });

    expect(result).toEqual({
      endpoint: "alibaba/happy-horse/reference-to-video",
      mode: "reference-to-video",
      input: {
        prompt: "combine references",
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "720p",
        image_urls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
      },
    });
  });

  it("uses Seedance 2.0 with resolution and image_url for one reference", () => {
    const result = buildFalVideoRequest({
      prompt: "animate the still",
      model: "seedance-2.0",
      referenceImageUrls: ["https://example.com/ref-1.png"],
      aspectRatio: "21:9",
      duration: 15,
      resolution: "1080p",
    });

    expect(result).toEqual({
      endpoint: "bytedance/seedance-2.0/image-to-video",
      mode: "image-to-video",
      input: {
        prompt: "animate the still",
        duration: "15",
        aspect_ratio: "21:9",
        resolution: "1080p",
        generate_audio: true,
        image_url: "https://example.com/ref-1.png",
      },
    });
  });

  it("keeps Seedance audio on by default and honors an explicit silent request", () => {
    const request = {
      prompt: "a quiet street at dawn",
      model: "seedance-2.0",
      aspectRatio: "16:9",
      duration: 4,
    };

    expect(buildFalVideoRequest(request).input.generate_audio).toBe(true);
    expect(buildFalVideoRequest({ ...request, generateAudio: false }).input.generate_audio).toBe(
      false,
    );
    expect(
      buildFalVideoRequest({ ...request, model: "kling-v3-pro" }).input.generate_audio,
    ).toBeUndefined();
  });

  it("uses Seedance 2.0 image-to-video with end_image_url for start/end frames", () => {
    const result = buildFalVideoRequest({
      prompt: "transition from first frame to final frame",
      model: "seedance-2.0",
      startImageUrl: "https://example.com/start.png",
      endImageUrl: "https://example.com/end.png",
      aspectRatio: "16:9",
      duration: 8,
      resolution: "720p",
    });

    expect(result).toEqual({
      endpoint: "bytedance/seedance-2.0/image-to-video",
      mode: "image-to-video",
      input: {
        prompt: "transition from first frame to final frame",
        duration: "8",
        aspect_ratio: "16:9",
        resolution: "720p",
        generate_audio: true,
        image_url: "https://example.com/start.png",
        end_image_url: "https://example.com/end.png",
      },
    });
  });

  it("uses Seedance 2.0 Fast reference-to-video with image_urls for multiple references", () => {
    const result = buildFalVideoRequest({
      prompt: "combine references",
      model: "seedance-2.0-fast",
      referenceImageUrls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
      aspectRatio: "auto",
      duration: 4,
      resolution: "480p",
    });

    expect(result).toEqual({
      endpoint: "bytedance/seedance-2.0/fast/reference-to-video",
      mode: "reference-to-video",
      input: {
        prompt: "combine references",
        duration: "4",
        aspect_ratio: "auto",
        resolution: "480p",
        generate_audio: true,
        image_urls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
      },
    });
  });

  it("throws cleanly when Kling receives two references without an R2V endpoint", () => {
    expect(() =>
      buildFalVideoRequest({
        prompt: "combine references",
        model: "kling-v3-pro",
        referenceImageUrls: ["https://example.com/ref-1.png", "https://example.com/ref-2.png"],
      }),
    ).toThrow("Video model kling-v3-pro does not support reference-to-video on fal.ai");
  });
});

describe("buildFalVideoEditRequest", () => {
  it("builds Happy Horse edit input with default resolution", () => {
    expect(
      buildFalVideoEditRequest({
        prompt: "change the background",
        model: "happy-horse",
        videoUrl: "https://example.com/input.mp4",
        referenceImageUrls: ["https://example.com/ref.png"],
      }),
    ).toEqual({
      endpoint: "alibaba/happy-horse/video-edit",
      input: {
        prompt: "change the background",
        video_url: "https://example.com/input.mp4",
        resolution: "720p",
        reference_image_urls: ["https://example.com/ref.png"],
      },
    });
  });
});

describe("resolveVideoToUrl", () => {
  it("returns HTTP video URLs unchanged", async () => {
    await expect(resolveVideoToUrl("https://example.com/a.mp4")).resolves.toBe(
      "https://example.com/a.mp4",
    );
  });

  it("rejects data URLs without a comma separator", async () => {
    await expect(resolveVideoToUrl("data:video/mp4;base64AAAA")).rejects.toThrow(
      "HTTPS resource URL",
    );
  });

  it("rejects data URLs with empty payloads", async () => {
    await expect(resolveVideoToUrl("data:video/mp4;base64,")).rejects.toThrow("HTTPS resource URL");
  });

  it("rejects non-video data URL MIME types", async () => {
    await expect(resolveVideoToUrl("data:image/png;base64,AAAA")).rejects.toThrow(
      "HTTPS resource URL",
    );
  });

  it("rejects invalid raw base64", async () => {
    await expect(resolveVideoToUrl("not base64!!!")).rejects.toThrow();
  });
});
