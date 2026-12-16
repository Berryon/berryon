import type { FormData } from "undici";
import { describe, expect, it } from "vitest";
import {
  ApimartVideoGenerationAdapter,
  buildApimartVideoEditBody,
  buildApimartVideoGenerationBody,
  canApimartExecuteVideoModel,
} from "./apimart-video-adapter";

describe("APIMart video adapter", () => {
  it("builds HappyWan Standard and Prime requests for frames and omni-references", () => {
    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "Animate from first to last frame",
          model: "happywan",
          duration: 15,
          aspectRatio: "auto",
          resolution: "720p",
          videoInputMode: "start-end",
          generateAudio: true,
        },
        {
          startImageUrl: "https://img.example/start.png",
          endImageUrl: "https://img.example/end.png",
        },
      ),
    ).toEqual({
      model: "happywan",
      prompt: "Animate from first to last frame",
      duration: 15,
      resolution: "720P",
      aspect_ratio: "adaptive",
      audio: true,
      generation_type: "frame",
      image_urls: ["https://img.example/start.png", "https://img.example/end.png"],
    });

    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "Use 图1 with 视频1 and 音频1",
          model: "happywan-prime",
          duration: 45,
          aspectRatio: "21:9",
          resolution: "1080p",
          videoInputMode: "reference",
          referenceVideos: ["https://img.example/ref.mp4"],
          referenceVideoSeconds: [5],
          referenceAudios: ["https://img.example/bgm.mp3"],
          referenceAudioSeconds: [5],
        },
        { referenceImageUrls: ["https://img.example/char.png"] },
      ),
    ).toEqual({
      model: "happywan-prime",
      prompt: "Use 图1 with 视频1 and 音频1",
      duration: 45,
      resolution: "1080P",
      aspect_ratio: "21:9",
      audio: true,
      omni_reference_task_type: "reference",
      generation_type: "reference",
      image_urls: ["https://img.example/char.png"],
      video_urls: ["https://img.example/ref.mp4"],
      audio_urls: ["https://img.example/bgm.mp3"],
    });

    expect(canApimartExecuteVideoModel("happywan")).toBe(true);
    expect(canApimartExecuteVideoModel("happywan-prime")).toBe(true);
  });

  it("builds MAGI-2 frames without an edit payload", () => {
    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "Hold the opening frame",
          model: "magi-2",
          duration: 5,
          aspectRatio: "auto",
          videoInputMode: "first-frame",
          generateAudio: false,
        },
        { startImageUrl: "https://img.example/start.png" },
      ),
    ).toEqual({
      model: "magi-2",
      prompt: "Hold the opening frame",
      duration: 5,
      resolution: "1080p",
      generate_audio: false,
      aspect_ratio: "auto",
      image_urls: ["https://img.example/start.png"],
    });
    expect(canApimartExecuteVideoModel("magi-2")).toBe(true);
  });

  it("builds Seedance 2.0 Fast reference-to-video requests", () => {
    const body = buildApimartVideoGenerationBody(
      {
        prompt: "A city timelapse",
        model: "seedance-2.0-fast",
        duration: 8,
        aspectRatio: "21:9",
        resolution: "720p",
      },
      { referenceImageUrls: ["https://example.com/a.png", "https://example.com/b.png"] },
    );

    expect(body).toEqual({
      model: "doubao-seedance-2.0-fast",
      prompt: "A city timelapse",
      duration: 8,
      size: "21:9",
      resolution: "720p",
      generate_audio: true,
      image_urls: ["https://example.com/a.png", "https://example.com/b.png"],
    });
  });

  it("maps the VI05 audio switch for audio-capable models and rejects it otherwise", () => {
    const request = {
      prompt: "A silent timelapse",
      model: "seedance-2.0",
      duration: 5,
      aspectRatio: "16:9",
    };

    expect(buildApimartVideoGenerationBody(request).generate_audio).toBe(true);
    expect(buildApimartVideoGenerationBody({ ...request, audio: false }).generate_audio).toBe(
      false,
    );
    expect(buildApimartVideoGenerationBody({ ...request, audio: true }).generate_audio).toBe(true);
    expect(
      buildApimartVideoGenerationBody({
        prompt: "Seedance 1.5 without sound",
        model: "seedance-v1.5-pro",
        duration: 5,
        aspectRatio: "16:9",
        audio: false,
      }).audio,
    ).toBe(false);
    expect(() =>
      buildApimartVideoGenerationBody({
        prompt: "Veo without an audio field",
        model: "veo-3.1-generate-preview",
        duration: 8,
        aspectRatio: "16:9",
        audio: false,
      }),
    ).toThrow("audio is not supported for this video model");
  });

  it("maps Seedance 2.0 auto aspect ratio to APIMart adaptive size", () => {
    const body = buildApimartVideoGenerationBody({
      prompt: "A product video with adaptive framing",
      model: "seedance-2.0",
      duration: 5,
      aspectRatio: "auto",
      resolution: "720p",
    });

    expect(body).toMatchObject({
      model: "doubao-seedance-2.0",
      size: "adaptive",
      resolution: "720p",
    });
  });

  it("defaults audio on and honors an explicit silent request", () => {
    const request = {
      prompt: "A quiet gallery walk",
      model: "seedance-2.0" as const,
      duration: 4,
      aspectRatio: "16:9" as const,
      resolution: "480p" as const,
    };

    expect(buildApimartVideoGenerationBody(request)).toMatchObject({ generate_audio: true });
    expect(buildApimartVideoGenerationBody({ ...request, generateAudio: false })).toMatchObject({
      generate_audio: false,
    });
    expect(buildApimartVideoGenerationBody({ ...request, generateAudio: true })).toMatchObject({
      generate_audio: true,
    });
  });

  it("maps server-issued private-avatar asset refs as reference image_urls", () => {
    const request = {
      prompt: "Two people step into an orange photo booth",
      model: "seedance-2.0" as const,
      duration: 4,
      aspectRatio: "9:16" as const,
      resolution: "480p" as const,
    };
    const assets = ["asset://asset-a", "asset://asset-b"];

    expect(buildApimartVideoGenerationBody(request, { referenceAssets: assets })).toMatchObject({
      image_urls: assets,
    });
    expect(() =>
      buildApimartVideoGenerationBody(request, {
        referenceAssets: assets,
        startImageUrl: "https://example.com/start.png",
      }),
    ).toThrow(/private-avatar references/);
    expect(() =>
      buildApimartVideoGenerationBody(request, {
        referenceAssets: assets,
        referenceImageUrls: ["https://example.com/uploaded.png"],
      }),
    ).toThrow(/cannot be combined/);
  });

  it("builds Seedance start/end frame requests with explicit roles", () => {
    const body = buildApimartVideoGenerationBody(
      {
        prompt: "Transition from day to night",
        model: "seedance-2.0",
        duration: 5,
        aspectRatio: "16:9",
      },
      {
        startImageUrl: "https://example.com/start.png",
        endImageUrl: "https://example.com/end.png",
      },
    );

    expect(body.image_urls).toBeUndefined();
    expect(body.image_with_roles).toEqual([
      { url: "https://example.com/start.png", role: "first_frame" },
      { url: "https://example.com/end.png", role: "last_frame" },
    ]);
  });

  it("uses a ratio only for Kling 4.5 text prompts and preserves frame order", () => {
    const request = {
      prompt: "Lift off",
      model: "kling-v4.5-preview",
      duration: 45,
      aspectRatio: "21:9",
    } as const;
    expect(buildApimartVideoGenerationBody(request)).toEqual({
      model: request.model,
      prompt: request.prompt,
      duration: 45,
      aspect_ratio: "21:9",
      resolution: "1080p",
    });
    const startImageUrl = "https://example.com/a.png",
      endImageUrl = "https://example.com/b.png";
    for (const frames of [[startImageUrl], [startImageUrl, endImageUrl]]) {
      expect(
        buildApimartVideoGenerationBody(
          { ...request, resolution: "480p" },
          { startImageUrl, endImageUrl: frames[1] },
        ),
      ).toEqual({
        model: request.model,
        prompt: request.prompt,
        duration: 45,
        resolution: "480p",
        image_urls: frames,
      });
    }
  });

  it("builds Kling Pro and Veo official requests", () => {
    expect(
      buildApimartVideoGenerationBody({
        prompt: "A concert stage",
        model: "kling-v3-pro",
        duration: 10,
        aspectRatio: "16:9",
      }),
    ).toMatchObject({ model: "kling-v3", mode: "pro", duration: 10, aspect_ratio: "16:9" });

    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "A smooth transition",
          model: "veo-3.1-generate-preview",
          duration: 8,
          aspectRatio: "16:9",
          resolution: "1080p",
        },
        {
          startImageUrl: "https://example.com/start.png",
          endImageUrl: "https://example.com/end.png",
        },
      ),
    ).toMatchObject({
      model: "veo3.1-quality-official",
      first_frame_image: "https://example.com/start.png",
      last_frame_image: "https://example.com/end.png",
    });
  });

  it("builds HappyHorse edit requests with APIMart resolution casing", () => {
    const body = buildApimartVideoEditBody(
      {
        projectId: "00000000-0000-4000-8000-000000000001",
        prompt: "Restyle this clip",
        videoUrl: "https://example.com/source.mp4",
        inputDuration: 8,
        inputWidth: 1920,
        inputHeight: 1080,
        model: "happy-horse",
        resolution: "720p",
      },
      {
        videoUrl: "https://example.com/source.mp4",
        referenceImageUrls: ["https://example.com/style.png"],
      },
    );

    expect(body).toEqual({
      model: "happyhorse-1.0",
      prompt: "Restyle this clip",
      video_url: "https://example.com/source.mp4",
      resolution: "720P",
      image_urls: ["https://example.com/style.png"],
    });
  });

  it("downloads completed video task results", async () => {
    const requests: Array<{ url: string; body?: string }> = [];
    const fetch = async (url: string, init?: { body?: string | FormData }) => {
      requests.push({ url, body: typeof init?.body === "string" ? init.body : undefined });
      if (url.endsWith("/v1/videos/generations")) {
        return new Response(JSON.stringify({ code: 200, data: [{ task_id: "task-video-1" }] }));
      }
      if (url.includes("/v1/tasks/task-video-1")) {
        return new Response(
          JSON.stringify({
            code: 200,
            data: {
              status: "completed",
              result: { videos: [{ url: ["https://cdn.example.com/out.mp4"] }] },
            },
          }),
        );
      }
      if (url === "https://cdn.example.com/out.mp4") {
        return new Response("video-bytes", { headers: { "content-type": "video/mp4" } });
      }
      return new Response("not found", { status: 404 });
    };
    const adapter = new ApimartVideoGenerationAdapter({
      apiKey: "test-key",
      fetch,
      pollIntervalMs: 1,
    });

    const result = await adapter.generateVideo({
      prompt: "A concert stage",
      model: "kling-v3-pro",
      duration: 5,
      aspectRatio: "16:9",
    });

    expect(result.videoData.toString()).toBe("video-bytes");
    expect(result.providerRequestId).toBe("task-video-1");
    expect(JSON.parse(requests[0].body || "{}")).toMatchObject({
      model: "kling-v3",
      mode: "pro",
    });
  });

  it("knows which video models APIMart can execute", () => {
    expect(canApimartExecuteVideoModel("seedance-2.0")).toBe(true);
    expect(canApimartExecuteVideoModel("happy-horse")).toBe(true);
    expect(canApimartExecuteVideoModel("minimax-h3")).toBe(true);
    expect(canApimartExecuteVideoModel("grok-imagine-video-1.5")).toBe(true);
    expect(canApimartExecuteVideoModel("unknown")).toBe(false);
  });

  it("builds MiniMax H3 text, frame, and reference bodies with uppercase resolution", () => {
    expect(
      buildApimartVideoGenerationBody({
        prompt: "A lantern parade",
        model: "minimax-h3",
        duration: 5,
        aspectRatio: "21:9",
      }),
    ).toEqual({
      model: "MiniMax-H3",
      prompt: "A lantern parade",
      duration: 5,
      aspect_ratio: "21:9",
      resolution: "2K",
    });

    expect(
      buildApimartVideoGenerationBody(
        { prompt: "Hold the first frame", model: "minimax-h3", duration: 4, aspectRatio: "16:9" },
        { startImageUrl: "https://example.com/start.png" },
      ),
    ).toMatchObject({
      first_frame_image: "https://example.com/start.png",
      resolution: "2K",
    });

    expect(
      buildApimartVideoGenerationBody(
        { prompt: "Cross the frames", model: "minimax-h3", duration: 15, aspectRatio: "9:16" },
        {
          startImageUrl: "https://example.com/start.png",
          endImageUrl: "https://example.com/end.png",
        },
      ),
    ).toMatchObject({
      first_frame_image: "https://example.com/start.png",
      last_frame_image: "https://example.com/end.png",
    });

    const references = Array.from({ length: 9 }, (_, index) => `https://example.com/${index}.png`);
    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "Follow the references",
          model: "minimax-h3",
          duration: 8,
          aspectRatio: "1:1",
          resolution: "768p",
        },
        { referenceImageUrls: references },
      ),
    ).toMatchObject({ image_urls: references, resolution: "768P" });

    expect(
      buildApimartVideoGenerationBody({
        prompt: "Uppercase 2K",
        model: "minimax-h3",
        duration: 5,
        aspectRatio: "16:9",
        resolution: "2k",
      }).resolution,
    ).toBe("2K");

    expect(() =>
      buildApimartVideoGenerationBody(
        { prompt: "Mixed", model: "minimax-h3", duration: 5, aspectRatio: "16:9" },
        {
          startImageUrl: "https://example.com/start.png",
          referenceImageUrls: ["https://example.com/ref.png"],
        },
      ),
    ).toThrow(/referenceImages/);
  });

  it("builds Grok Imagine Video 1.5 bodies and rejects non-HTTPS images", () => {
    const omitted = buildApimartVideoGenerationBody({
      prompt: "A quiet street",
      model: "grok-imagine-video-1.5",
      aspectRatio: "16:9",
      resolution: "1080p",
    });
    expect(omitted).toEqual({
      model: "grok-imagine-video-1.5",
      prompt: "A quiet street",
      duration: 8,
      aspect_ratio: "16:9",
      resolution: "1080p",
    });
    expect(omitted.image_urls).toBeUndefined();

    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "From a still",
          model: "grok-imagine-video-1.5",
          duration: 1,
          aspectRatio: "3:2",
        },
        { startImageUrl: "https://example.com/start.png" },
      ),
    ).toMatchObject({
      duration: 1,
      aspect_ratio: "3:2",
      resolution: "480p",
      image_urls: ["https://example.com/start.png"],
    });

    expect(
      buildApimartVideoGenerationBody(
        {
          prompt: "References",
          model: "grok-imagine-video-1.5",
          duration: 15,
          aspectRatio: "auto",
          resolution: "720p",
        },
        { referenceImageUrls: ["https://example.com/ref.png"] },
      ),
    ).toMatchObject({
      duration: 15,
      aspect_ratio: "auto",
      resolution: "720p",
      image_urls: ["https://example.com/ref.png"],
    });

    expect(
      buildApimartVideoGenerationBody(
        { prompt: "Empty refs", model: "grok-imagine-video-1.5", duration: 8, aspectRatio: "1:1" },
        { referenceImageUrls: [] },
      ).image_urls,
    ).toBeUndefined();

    expect(() =>
      buildApimartVideoGenerationBody(
        { prompt: "HTTP image", model: "grok-imagine-video-1.5", duration: 8, aspectRatio: "16:9" },
        { referenceImageUrls: ["http://example.com/ref.png"] },
      ),
    ).toThrow(/HTTPS/);
  });
});
