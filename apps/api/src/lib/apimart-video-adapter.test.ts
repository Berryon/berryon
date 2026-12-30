import {
  type PricingTariffSnapshot,
  SEEDANCE_2_5_MODEL_IDS,
  SEEDANCE_2_5_MODELS,
  setActivePricingTariffs,
} from "@repo/shared";
import type { FormData } from "undici";
import { afterEach, describe, expect, it } from "vitest";
import {
  ApimartVideoGenerationAdapter,
  buildApimartVideoEditBody,
  buildApimartVideoGenerationBody,
  canApimartExecuteVideoModel,
} from "./apimart-video-adapter";
import { buildFalVideoRequest, canFalExecuteVideoModel } from "./fal-ai-utils";

describe("APIMart video adapter", () => {
  it.each([
    "seedance-2.0",
    "seedance-2.0-fast",
    "happy-horse",
    "minimax-h3",
    "veo-3.1-generate-preview",
    "veo-3.1-fast-generate-preview",
  ])("maps design and node canvas first frames identically for %s", (model) => {
    const input = { model, prompt: "Dawn", videoInputMode: "first-frame" as const };
    const url = "https://img.example/start.png";
    const design = buildApimartVideoGenerationBody(
      { ...input, referenceImages: ["local.png"] },
      { referenceImageUrls: [url] },
    );
    const flow = buildApimartVideoGenerationBody({ ...input, startImage: url });
    expect(design).toEqual(flow);
    expect(flow.image_urls).toBeUndefined();
    if (model.startsWith("seedance")) {
      expect(flow.image_with_roles).toEqual([{ url, role: "first_frame" }]);
    } else {
      expect(flow.first_frame_image).toBe(url);
    }
    if (!model.startsWith("veo")) {
      const reference = buildApimartVideoGenerationBody({
        ...input,
        videoInputMode: "reference",
        referenceImages: [url],
      });
      expect(reference.image_urls).toEqual([url]);
      expect(reference.first_frame_image).toBeUndefined();
      expect(reference.image_with_roles).toBeUndefined();
    }
  });

  it.each(["magi-2", "happywan", "happywan-prime"])(
    "keeps staged media in video-only and mixed reference mode for %s",
    (model) => {
      const input = {
        model,
        prompt: "A wave",
        videoInputMode: "reference" as const,
        referenceVideos: ["local.mp4"],
        referenceVideoSeconds: [4],
      };
      const referenceVideoUrls = ["https://img.example/clip.mp4"];
      const referenceImageUrls = ["https://img.example/style.png"];
      const clip = buildApimartVideoGenerationBody(input, { referenceVideoUrls });
      expect(clip.video_urls).toEqual(referenceVideoUrls);
      expect(clip.image_urls).toBeUndefined();
      const mixed = buildApimartVideoGenerationBody(input, {
        referenceVideoUrls,
        referenceImageUrls,
      });
      expect(mixed).toMatchObject({
        video_urls: referenceVideoUrls,
        image_urls: referenceImageUrls,
        omni_reference_task_type: "reference",
      });
      expect(() =>
        buildApimartVideoGenerationBody(input, {
          referenceVideoUrls,
          startImageUrl: referenceImageUrls[0],
        }),
      ).toThrow(/cannot be combined/);
    },
  );

  it("rejects unsupported media instead of silently changing the request", () => {
    const input = { model: "happy-horse", prompt: "A wave" };
    expect(() =>
      buildApimartVideoGenerationBody({ ...input, referenceVideos: ["source.mp4"] }),
    ).toThrow(/reference video/);
    expect(() =>
      buildApimartVideoGenerationBody(input, { referenceAudioUrls: ["audio.mp3"] }),
    ).toThrow(/audio/);
    expect(() => buildApimartVideoGenerationBody(input, { endImageUrl: "end.png" })).toThrow(
      /requires a first frame/,
    );
    expect(() =>
      buildApimartVideoGenerationBody(input, {
        startImageUrl: "start.png",
        endImageUrl: "end.png",
      }),
    ).toThrow(/last frame/);
    expect(() =>
      buildApimartVideoGenerationBody({
        ...input,
        videoInputMode: "first-frame",
        referenceImages: ["a.png", "b.png"],
      }),
    ).toThrow(/accepts one image/);
  });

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

  it.each(["muse-video-2", "magi-2", "happywan"] as const)(
    "waits for a slow %s clip past the general limit",
    async (model) => {
      let polls = 0;
      const fetch = async (url: string) => {
        if (url.endsWith("/v1/videos/generations"))
          return Response.json({ code: 200, data: [{ task_id: "slow" }] });
        if (!url.includes("/v1/tasks/slow")) return new Response("video-bytes");
        polls += 1;
        return Response.json({
          code: 200,
          data:
            polls < 4
              ? { status: "processing" }
              : {
                  status: "completed",
                  result: { videos: [{ url: ["https://cdn.example.com/out.mp4"] }] },
                },
        });
      };
      const adapter = new ApimartVideoGenerationAdapter({
        apiKey: "test-key",
        fetch,
        pollIntervalMs: 5,
        timeoutMs: 10,
      });
      const result = await adapter.generateVideo({
        prompt: "Rain on glass",
        model,
        duration: 5,
        aspectRatio: "16:9",
      });
      expect(result.videoData.toString()).toBe("video-bytes");
    },
  );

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

describe("Seedance 2.5 family APIMart protocol", () => {
  it.each(SEEDANCE_2_5_MODEL_IDS)(
    "builds every duration and supported resolution body for %s",
    (modelId) => {
      const spec = SEEDANCE_2_5_MODELS[modelId];
      expect(canApimartExecuteVideoModel(modelId)).toBe(true);
      for (const resolution of spec.capabilities.supportedResolutions) {
        for (const duration of spec.capabilities.supportedDurations) {
          expect(
            buildApimartVideoGenerationBody({
              prompt: "A product launch film",
              model: modelId,
              duration,
              aspectRatio: "16:9",
              resolution,
            }),
          ).toEqual({
            model: spec.apimart.model,
            prompt: "A product launch film",
            duration,
            size: "16:9",
            resolution,
            generate_audio: true,
          });
        }
      }
    },
  );

  it.each(SEEDANCE_2_5_MODEL_IDS)("maps the audio switch to generate_audio for %s", (modelId) => {
    const base = { prompt: "Soft rain", model: modelId, duration: 5, aspectRatio: "16:9" };
    expect(buildApimartVideoGenerationBody(base).generate_audio).toBe(true);
    expect(buildApimartVideoGenerationBody({ ...base, generateAudio: false }).generate_audio).toBe(
      false,
    );
    expect(buildApimartVideoGenerationBody({ ...base, generateAudio: true }).generate_audio).toBe(
      true,
    );
    expect(buildApimartVideoGenerationBody({ ...base, audio: false }).generate_audio).toBe(false);
    expect(buildApimartVideoGenerationBody({ ...base, audio: true }).generate_audio).toBe(true);
    const body = buildApimartVideoGenerationBody({
      ...base,
      audio: true,
      generateAudio: false,
    });
    expect(body.generate_audio).toBe(false);
    expect(body.audio).toBeUndefined();
  });

  it.each(SEEDANCE_2_5_MODEL_IDS)(
    "maps supported aspect ratios and the default resolution for %s",
    (modelId) => {
      const spec = SEEDANCE_2_5_MODELS[modelId];
      for (const aspectRatio of spec.capabilities.supportedAspectRatios) {
        const body = buildApimartVideoGenerationBody({
          prompt: "Ratio check",
          model: modelId,
          duration: 5,
          aspectRatio,
        });
        expect(body.size).toBe(
          aspectRatio === "auto" ? (spec.apimart.autoAspectRatioValue ?? "auto") : aspectRatio,
        );
      }
      expect(
        buildApimartVideoGenerationBody({
          prompt: "Default resolution",
          model: modelId,
          duration: 5,
        }).resolution,
      ).toBe("720p");
    },
  );

  it.each(SEEDANCE_2_5_MODEL_IDS)("rejects unsupported media and frames for %s", (modelId) => {
    const base = { prompt: "A wave", model: modelId, duration: 5, aspectRatio: "16:9" };
    expect(() =>
      buildApimartVideoGenerationBody({
        ...base,
        referenceVideos: ["https://img.example/clip.mp4"],
      }),
    ).toThrow(/reference video or audio/);
    expect(() =>
      buildApimartVideoGenerationBody(base, {
        referenceAudioUrls: ["https://img.example/sound.mp3"],
      }),
    ).toThrow(/reference video or audio/);
    expect(() =>
      buildApimartVideoGenerationBody({
        ...base,
        startImage: "https://img.example/start.png",
        referenceImages: ["https://img.example/ref.png"],
      }),
    ).toThrow(/cannot be combined/);
    expect(() =>
      buildApimartVideoGenerationBody(base, { endImageUrl: "https://img.example/end.png" }),
    ).toThrow(/requires a first frame/);
    expect(() =>
      buildApimartVideoGenerationBody(
        { ...base, videoInputMode: "reference" },
        { startImageUrl: "https://img.example/start.png" },
      ),
    ).toThrow(/cannot be combined/);
    expect(() =>
      buildApimartVideoGenerationBody({
        ...base,
        videoInputMode: "first-frame",
        referenceImages: ["https://img.example/a.png", "https://img.example/b.png"],
      }),
    ).toThrow(/accepts one image/);
  });
});

describe("APIMart catalog video template", () => {
  const catalogModel: NonNullable<PricingTariffSnapshot["videoModels"]>[number] = {
    id: "catalog-seedance-3.0",
    name: "Seedance 3.0",
    adapter: "apimart-seedance-text-v1",
    upstreamModel: "seedance-3.0",
    durations: [4, 5, 8],
    defaultDuration: 8,
    aspectRatios: ["auto", "16:9", "9:16"],
    defaultResolution: "720p",
    rates: { "480p": 100_000, "720p": 200_000 },
  };
  const catalogSnapshot: PricingTariffSnapshot = {
    schemaVersion: 1,
    revision: "000004-20261219T130000Z-catalog1",
    updatedAt: "2026-12-19T13:00:00Z",
    profiles: {},
    videoModels: [catalogModel],
  };

  afterEach(() => {
    setActivePricingTariffs(null);
  });

  it("builds the constrained Seedance text-to-video body with ticket defaults", () => {
    setActivePricingTariffs(catalogSnapshot);
    expect(canApimartExecuteVideoModel(catalogModel.id)).toBe(true);
    expect(canFalExecuteVideoModel(catalogModel.id)).toBe(false);
    expect(
      buildApimartVideoGenerationBody({
        model: catalogModel.id,
        prompt: "A harbor at dawn",
        aspectRatio: "auto",
      }),
    ).toEqual({
      model: "seedance-3.0",
      prompt: "A harbor at dawn",
      duration: 8,
      size: "adaptive",
      resolution: "720p",
      generate_audio: true,
    });
    expect(
      buildApimartVideoGenerationBody({
        model: catalogModel.id,
        prompt: "A harbor at dusk",
        duration: 5,
        aspectRatio: "9:16",
        resolution: "480p",
        generateAudio: false,
      }),
    ).toMatchObject({
      model: "seedance-3.0",
      duration: 5,
      size: "9:16",
      resolution: "480p",
      generate_audio: false,
    });
  });

  it("rejects media, unsupported resolution, editing, and fal execution", () => {
    setActivePricingTariffs(catalogSnapshot);
    const base = {
      model: catalogModel.id,
      prompt: "A harbor",
      duration: 8,
      aspectRatio: "16:9",
    };
    expect(() =>
      buildApimartVideoGenerationBody({ ...base, referenceImages: ["https://img.example/a.png"] }),
    ).toThrow(/text-to-video only/);
    expect(() =>
      buildApimartVideoGenerationBody(base, { startImageUrl: "https://img.example/a.png" }),
    ).toThrow(/text-to-video only/);
    expect(() => buildApimartVideoGenerationBody({ ...base, videoInputMode: "reference" })).toThrow(
      /text-to-video only/,
    );
    expect(() => buildApimartVideoGenerationBody({ ...base, resolution: "1080p" })).toThrow(
      /does not support resolution/,
    );
    expect(() =>
      buildApimartVideoEditBody(
        {
          projectId: "00000000-0000-4000-8000-000000000001",
          prompt: "Edit",
          model: catalogModel.id as never,
          videoUrl: "https://img.example/source.mp4",
          inputDuration: 4,
          inputWidth: 1280,
          inputHeight: 720,
          resolution: "720p",
        },
        { videoUrl: "https://img.example/source.mp4" },
      ),
    ).toThrow(/text-to-video only/);
    expect(() => buildFalVideoRequest(base)).toThrow(/not supported by fal/);
  });

  it("uses a pinned catalog execution spec without a process catalog and rejects mismatched fields", () => {
    const spec = {
      version: 1,
      adapterKind: "apimart-video",
      endpoint: "v1/videos/generations",
      input: {
        model: "seedance-3.0",
        prompt: "A harbor at dawn",
        duration: 8,
        size: "adaptive",
        resolution: "720p",
        generate_audio: true,
      },
    } as const;
    const pinned = {
      model: catalogModel.id,
      prompt: "A harbor at dawn",
      duration: 8,
      aspectRatio: "auto",
      resolution: "720p" as const,
    };
    setActivePricingTariffs(null);
    expect(
      buildApimartVideoGenerationBody({
        ...pinned,
        executionSpec: { ...spec, input: { ...spec.input } },
      }),
    ).toEqual(spec.input);
    expect(() =>
      buildApimartVideoGenerationBody({
        ...pinned,
        resolution: "480p",
        executionSpec: { ...spec, input: { ...spec.input } },
      }),
    ).toThrow(/does not match resolution/);
    expect(() =>
      buildApimartVideoGenerationBody({
        ...pinned,
        executionSpec: {
          ...spec,
          input: { ...spec.input, image_urls: ["https://img.example/a.png"] },
        },
      }),
    ).toThrow(/unexpected provider fields/);
  });

  it("rejects paused, delisted, or malformed catalog entries", () => {
    setActivePricingTariffs({
      ...catalogSnapshot,
      pausedModels: ["apimart/seedance-3.0"],
    });
    expect(canApimartExecuteVideoModel(catalogModel.id)).toBe(false);
    expect(() =>
      buildApimartVideoGenerationBody({
        model: catalogModel.id,
        prompt: "Paused",
        duration: 8,
        aspectRatio: "16:9",
      }),
    ).toThrow(/not available/);

    setActivePricingTariffs({
      ...catalogSnapshot,
      videoModels: [{ ...catalogModel, upstreamModel: "bad/slug" as never }],
    });
    expect(canApimartExecuteVideoModel(catalogModel.id)).toBe(false);
    expect(() =>
      buildApimartVideoGenerationBody({
        model: catalogModel.id,
        prompt: "Malformed",
        duration: 8,
        aspectRatio: "16:9",
      }),
    ).toThrow(/not available/);
  });

  it("maps Seedance 2.6 text, 4K, reference images, and adaptive start/end frames to seedance-2-6", () => {
    expect(
      buildApimartVideoGenerationBody({
        model: "seedance-2.6",
        prompt: "A falcon diving through sunlit clouds",
        duration: 10,
        aspectRatio: "16:9",
        resolution: "4k",
        audio: false,
      }),
    ).toEqual({
      model: "seedance-2-6",
      prompt: "A falcon diving through sunlit clouds",
      duration: 10,
      size: "16:9",
      resolution: "4k",
      generate_audio: false,
    });

    expect(
      buildApimartVideoGenerationBody(
        {
          model: "seedance-2.6",
          prompt: "Transition smoothly",
          duration: 6,
          aspectRatio: "16:9",
          resolution: "1080p",
        },
        {
          startImageUrl: "https://img.example/start.png",
          endImageUrl: "https://img.example/end.png",
        },
      ),
    ).toEqual({
      model: "seedance-2-6",
      prompt: "Transition smoothly",
      duration: 6,
      size: "adaptive",
      resolution: "1080p",
      generate_audio: true,
      image_with_roles: [
        { url: "https://img.example/start.png", role: "first_frame" },
        { url: "https://img.example/end.png", role: "last_frame" },
      ],
    });

    expect(
      buildApimartVideoGenerationBody(
        {
          model: "seedance-2.6",
          prompt: "Keep the hero outfit consistent",
          duration: 8,
          aspectRatio: "auto",
          videoInputMode: "reference",
        },
        {
          referenceImageUrls: ["https://img.example/ref-1.png", "https://img.example/ref-2.png"],
        },
      ),
    ).toEqual({
      model: "seedance-2-6",
      prompt: "Keep the hero outfit consistent",
      duration: 8,
      size: "adaptive",
      resolution: "720p",
      generate_audio: true,
      image_urls: ["https://img.example/ref-1.png", "https://img.example/ref-2.png"],
    });
  });

  it("maps Seedance 2.6 Flash text, one frame, two frames, and references to seedance-2-6-flash", () => {
    const base = {
      model: "seedance-2.6-flash",
      prompt: "A fox crosses a sunlit forest",
      duration: 8,
      aspectRatio: "16:9",
    } as const;
    const body = {
      model: "seedance-2-6-flash",
      prompt: base.prompt,
      duration: 8,
      generate_audio: true,
    };
    for (const resolution of ["480p", "720p", "1080p"] as const) {
      expect(buildApimartVideoGenerationBody({ ...base, resolution, audio: false })).toEqual({
        ...body,
        size: "16:9",
        resolution,
        generate_audio: false,
      });
    }

    const startImageUrl = "https://img.example/start.png";
    const endImageUrl = "https://img.example/end.png";
    expect(buildApimartVideoGenerationBody(base, { startImageUrl })).toEqual({
      ...body,
      size: "adaptive",
      resolution: "720p",
      image_with_roles: [{ url: startImageUrl, role: "first_frame" }],
    });
    expect(buildApimartVideoGenerationBody(base, { startImageUrl, endImageUrl })).toEqual({
      ...body,
      size: "adaptive",
      resolution: "720p",
      image_with_roles: [
        { url: startImageUrl, role: "first_frame" },
        { url: endImageUrl, role: "last_frame" },
      ],
    });

    const referenceImageUrls = Array.from(
      { length: 10 },
      (_, index) => `https://img.example/ref-${index}.png`,
    );
    expect(
      buildApimartVideoGenerationBody(
        { ...base, videoInputMode: "reference" },
        { referenceImageUrls },
      ),
    ).toEqual({ ...body, size: "16:9", resolution: "720p", image_urls: referenceImageUrls });
  });
});

it("maps all PixVerse tiers and modes to each supplier", async () => {
  const { buildFalVideoRequest } = await import("./fal-video-request");
  const url = "https://example.com/a.jpg";
  const model = "pixverse-v7";
  expect(buildApimartVideoGenerationBody({ model, prompt: "go" })).toEqual({
    model,
    prompt: "go",
    duration: 5,
    resolution: "720p",
    audio: true,
    aspect_ratio: "16:9",
  });
  for (const resolution of ["480p", "720p", "1080p", "2k"] as const) {
    const common = { prompt: "go", duration: 45, resolution };
    const params = { model, ...common, audio: false, aspectRatio: "3:2" };
    const ap = { model, ...common, audio: false };
    const fal = { ...common, generate_audio_switch: false };
    expect(buildApimartVideoGenerationBody(params)).toEqual({ ...ap, aspect_ratio: "3:2" });
    expect(buildFalVideoRequest(params)).toEqual({
      endpoint: "pixverse/v7/text-to-video",
      mode: "text-to-video",
      input: { ...fal, aspect_ratio: "3:2" },
    });
    const frame = { ...params, startImage: url };
    expect(buildApimartVideoGenerationBody(frame)).toEqual({ ...ap, image_urls: [url] });
    expect(buildFalVideoRequest(frame)).toEqual({
      endpoint: "pixverse/v7/image-to-video",
      mode: "image-to-video",
      input: { ...fal, image_url: url },
    });
    const ref = {
      ...params,
      prompt: "@Image1!",
      aspectRatio: "auto",
      videoInputMode: "reference" as const,
      referenceImages: [url],
    };
    expect(buildApimartVideoGenerationBody(ref)).toEqual({
      ...ap,
      prompt: "@Image1 !",
      aspect_ratio: "auto",
      image_references: [{ url, ref_name: "Image1" }],
    });
    expect(buildFalVideoRequest(ref)).toEqual({
      endpoint: "pixverse/v7/reference-to-video",
      mode: "reference-to-video",
      input: {
        ...fal,
        prompt: "@Image1 !",
        aspect_ratio: "auto",
        image_references: [{ image_url: url, ref_name: "Image1" }],
      },
    });
  }
});
