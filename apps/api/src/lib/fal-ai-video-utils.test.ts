import {
  MAX_ASSET_AUDIO_SIZE,
  MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  MAX_UPLOAD_SIZE,
} from "@repo/shared";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateFalVideo } from "./fal-ai";
import {
  buildFalVideoEditRequest,
  buildFalVideoRequest,
  FAL_VIDEO_EDIT_MAP,
  FAL_VIDEO_I2V_MAP,
  FAL_VIDEO_R2V_MAP,
  FAL_VIDEO_T2V_MAP,
  resolveVideoToUrl,
} from "./fal-ai-utils";
import { assertFalVideoEditRequest } from "./fal-video-request";
import * as r2 from "./r2";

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
  it("rejects unsupported inputs before submitting Happy Horse edits", () => {
    const params = {
      model: "happy-horse" as const,
      projectId: "p",
      prompt: "edit",
      videoUrl: "https://example.com/a.mp4",
      inputWidth: 1280,
      inputHeight: 720,
      inputDuration: 4,
      resolution: "720p" as const,
    };
    expect(() => assertFalVideoEditRequest(params)).not.toThrow();
    expect(() => assertFalVideoEditRequest({ ...params, inputWidth: 1920 })).toThrow(
      "aspect ratio",
    );
    expect(() => assertFalVideoEditRequest({ ...params, inputHeight: 319 })).toThrow("dimensions");
    expect(() => assertFalVideoEditRequest({ ...params, resolution: "480p" })).toThrow(
      "720p or 1080p",
    );
    expect(() =>
      assertFalVideoEditRequest({
        ...params,
        referenceImages: Array(6).fill("https://example.com/a.jpg"),
      }),
    ).toThrow("5 reference images");
  });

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

const { upload, subscribe } = vi.hoisted(() => ({ upload: vi.fn(), subscribe: vi.fn() }));
vi.mock("./fal-expand-image", () => ({ expandFalImage: vi.fn() }));
vi.mock("./media-byok-context", () => ({
  getFalClient: () => ({ subscribe, storage: { upload } }),
}));

describe("fal.ai multimodal reference staging", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    upload.mockReset();
    subscribe.mockReset();
  });
  const origin = "http://localhost:8080/media";
  it.each([
    ["mp3", "audio/mpeg"],
    ["wav", "audio/wav"],
    ["aac", "audio/aac"],
    ["m4a", "audio/mp4"],
    ["ogg", "audio/ogg"],
    ["webm", "audio/webm"],
  ])("stages Muse local %s audio with the asset-library limit and MIME type", async (ext, mime) => {
    vi.stubEnv("S3_PUBLIC_URL", origin);
    vi.stubEnv("SELF_HOST_MODE", "true");
    const key = `generation-prepared/muse/2026-12-18/clip.${ext}`;
    const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(Buffer.from("audio"));
    upload.mockResolvedValue("https://uploads.example.test/audio");
    subscribe.mockRejectedValue(new Error("stop after submit"));
    await expect(
      generateFalVideo({
        model: "muse-video-2",
        prompt: "sound @Audio1",
        referenceAudios: [`${origin}/${key}`],
      }),
    ).rejects.toThrow("stop after submit");
    expect(read).toHaveBeenCalledWith(key, MAX_ASSET_AUDIO_SIZE);
    expect(upload.mock.calls[0][0].type).toBe(mime);
    expect(subscribe).toHaveBeenCalledWith(
      "meta/muse-video-2/reference-to-video",
      expect.objectContaining({
        input: expect.objectContaining({
          reference_audio_urls: ["https://uploads.example.test/audio"],
        }),
      }),
    );
  });
  it("uploads verified local Muse inputs to fal and uses video_urls for video-to-video", async () => {
    vi.stubEnv("S3_PUBLIC_URL", origin);
    vi.stubEnv("SELF_HOST_MODE", "true");
    const key = "generation-prepared/muse/2026-12-18/clip.mp4";
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "blue" } })
      .png()
      .toBuffer();
    const read = vi
      .spyOn(r2, "readR2Bytes")
      .mockResolvedValueOnce(png)
      .mockResolvedValue(Buffer.from("clip"));
    upload
      .mockResolvedValueOnce("https://uploads.example.test/first.png")
      .mockResolvedValue("https://uploads.example.test/clip.mp4");
    subscribe.mockRejectedValue(new Error("stop after submit"));
    await expect(
      generateFalVideo({
        model: "muse-video-2",
        prompt: "move @Video1",
        videoInputMode: "reference",
        referenceImages: [`${origin}/assets/first.png`],
        referenceVideos: [`${origin}/${key}`],
        referenceVideoSeconds: [4.5],
      }),
    ).rejects.toThrow("stop after submit");
    expect(read).toHaveBeenCalledWith("assets/first.png", MAX_UPLOAD_SIZE);
    expect(read).toHaveBeenCalledWith(key, MAX_BUFFERED_VIDEO_REFERENCE_SIZE);
    expect(subscribe).toHaveBeenCalledWith(
      "meta/muse-video-2/video-to-video",
      expect.objectContaining({
        input: {
          prompt: "move @Video1",
          duration: 5,
          resolution: "720p",
          aspect_ratio: "16:9",
          reference_image_urls: ["https://uploads.example.test/first.png"],
          video_urls: ["https://uploads.example.test/clip.mp4"],
        },
      }),
    );
  });

  it("refuses unsupported local audio before staging any media", async () => {
    const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(Buffer.from("clip"));
    await expect(
      generateFalVideo({
        model: "happywan",
        prompt: "animate",
        referenceImages: [`${origin}/assets/ref.png`],
        referenceAudios: [`${origin}/assets/track.ogg`],
        referenceAudioSeconds: [3],
      }),
    ).rejects.toThrow("MP3 or WAV");
    expect(read).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it.each(["happywan", "happywan-prime", "magi-2"])(
    "stages local clips and keeps public and mixed references in order for %s",
    async (model) => {
      vi.stubEnv("S3_PUBLIC_URL", origin);
      vi.stubEnv("SELF_HOST_MODE", "true");
      vi.spyOn(r2, "readR2Bytes").mockResolvedValue(Buffer.from("clip"));
      const publicVideo = "https://example.test/first.mp4";
      const image = "https://example.test/first.png";
      upload.mockImplementation(async (file: File) => `https://uploads.example.test/${file.name}`);
      subscribe.mockRejectedValue(new Error("stop after submit"));
      await expect(
        generateFalVideo({
          model,
          prompt: "move",
          videoInputMode: "reference",
          referenceImages: [image],
          referenceVideos: [publicVideo, `${origin}/assets/second.mp4`],
          referenceVideoSeconds: [3, 3],
          referenceAudios: [`${origin}/assets/sound.wav`],
          referenceAudioSeconds: [3],
          generateAudio: false,
        }),
      ).rejects.toThrow("stop after submit");
      expect(upload.mock.calls.map(([file]) => file.type)).toEqual(["video/mp4", "audio/wav"]);
      expect(subscribe).toHaveBeenCalledTimes(1);
      expect(subscribe).toHaveBeenCalledWith(
        FAL_VIDEO_R2V_MAP[model],
        expect.objectContaining({
          input: expect.objectContaining({
            reference_image_urls: [image],
            reference_video_urls: [publicVideo, "https://uploads.example.test/second.mp4"],
            reference_audio_urls: ["https://uploads.example.test/sound.wav"],
            [model === "magi-2" ? "generate_audio" : "audio"]: false,
          }),
        }),
      );
    },
  );
});
