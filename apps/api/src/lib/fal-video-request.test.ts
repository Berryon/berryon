import { VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { describe, expect, it } from "vitest";
import {
  assertFalVideoRequest,
  buildFalVideoRequest,
  FAL_VIDEO_I2V_MAP,
  FAL_VIDEO_R2V_MAP,
  FAL_VIDEO_T2V_MAP,
} from "./fal-video-request";
import type { GenerateVideoParams } from "./generation-types";

describe("fal.ai video model coverage", () => {
  const first = "https://example.com/first.png";
  const last = "https://example.com/last.png";
  const prompt = "pan left";

  it("covers all selectable text, first frame and multi-image modes", () => {
    expect(Object.keys(FAL_VIDEO_T2V_MAP).sort()).toEqual(Object.keys(VIDEO_MODEL_REGISTRY).sort());
    for (const m of Object.values(VIDEO_MODEL_REGISTRY)) {
      expect(!!FAL_VIDEO_I2V_MAP[m.id]).toBe(m.maxReferenceImages !== 0);
      expect(!!FAL_VIDEO_R2V_MAP[m.id]).toBe((m.maxReferenceImages ?? 1) > 1);
    }
  });

  it.each([
    ["veo-3.1-fast-generate-preview", "fal-ai/veo3.1/fast", 4, "4s"],
    ["veo-3.1-generate-preview", "fal-ai/veo3.1", 6, "6s"],
    ["kling-v4.5-preview", "kling/v4.5-preview/text-to-video", 45, 45],
    ["seedance-2.5", "bytedance/seedance-2.5/text-to-video", 30, "30"],
    ["seedance-2-5-flash", "bytedance/seedance-2.5/flash/text-to-video", 30, "30"],
    ["minimax-h3", "minimax/h3/text-to-video", 15, 15],
    ["grok-imagine-video-1.5", "xai/grok-imagine-video/v1.5/text-to-video", 1, 1],
    ["magi-2", "sand-ai/magi-2/text-to-video", 30, 30],
    ["happywan", "alibaba/happy-wan/text-to-video", 2, 2],
    ["happywan-prime", "alibaba/happy-wan/prime/text-to-video", 45, 45],
  ] as const)(
    "uses the native endpoint and duration for %s",
    (model, endpoint, duration, encoded) => {
      expect(buildFalVideoRequest({ prompt, model, duration })).toMatchObject({
        endpoint,
        mode: "text-to-video",
        input: { prompt, duration: encoded },
      });
    },
  );

  it.each(Object.keys(FAL_VIDEO_I2V_MAP))(
    "handles both canvas first-frame formats for %s",
    (model) => {
      const common = { model, prompt, videoInputMode: "first-frame" as const };
      const design = buildFalVideoRequest({ ...common, referenceImages: [first] });
      const flow = buildFalVideoRequest({ ...common, startImage: first });
      expect(design).toEqual(flow);
      expect(flow.mode).toBe("image-to-video");
      expect(flow.endpoint).toBe(FAL_VIDEO_I2V_MAP[model]);
      expect(Object.values(flow.input)).toContain(first);
      expect(buildFalVideoRequest(common).mode).toBe("text-to-video");
    },
  );

  it("routes first and last frames and respects fixed or case-sensitive provider fields", () => {
    const pair = {
      prompt,
      videoInputMode: "start-end" as const,
      startImage: first,
      endImage: last,
    };
    expect(
      buildFalVideoRequest({ ...pair, model: "minimax-h3", resolution: "768p" }).input,
    ).toEqual({
      prompt,
      duration: 5,
      image_url: first,
      end_image_url: last,
      resolution: "768P",
    });
    expect(
      buildFalVideoRequest({ ...pair, model: "kling-v4.5-preview", resolution: "480p" }).input,
    ).toEqual({
      prompt,
      duration: 5,
      start_image_url: first,
      end_image_url: last,
      resolution: "480p",
    });
    expect(
      buildFalVideoRequest({ ...pair, model: "magi-2", resolution: "1080p", audio: false }).input,
    ).toEqual({
      prompt,
      duration: 5,
      image_url: first,
      end_image_url: last,
      aspect_ratio: "16:9",
      generate_audio: false,
    });
    expect(
      buildFalVideoRequest({ ...pair, model: "happywan-prime", aspectRatio: "auto", audio: false })
        .input,
    ).toEqual({
      prompt,
      duration: 5,
      start_image_url: first,
      end_image_url: last,
      aspect_ratio: "adaptive",
      audio: false,
    });
  });

  it.each(["happywan", "happywan-prime", "magi-2"])(
    "keeps video-only reference mode for %s",
    (model) => {
      const video = "https://example.com/move.mp4";
      const request = buildFalVideoRequest({
        prompt,
        model,
        referenceVideos: [video],
        referenceVideoSeconds: [3],
      });
      expect(request.mode).toBe("reference-to-video");
      expect(request.input.reference_video_urls).toEqual([video]);
      expect(request.input.reference_image_urls).toBeUndefined();
    },
  );

  it.each([
    { model: "minimax-h3", duration: 4 },
    { model: "seedance-2-5-flash", resolution: "1080p" },
    { model: "seedance-2.6-flash", resolution: "480p" },
    { model: "seedance-2.6-flash", resolution: "4k" },
    { model: "seedance-2.5", startImage: first },
    { model: "grok-imagine-video-1.5", aspectRatio: "auto" },
    { model: "grok-imagine-video-1.5", referenceImages: Array(8).fill(first) },
    {
      model: "grok-imagine-video-1.5",
      videoInputMode: "reference",
      referenceImages: [first],
      resolution: "1080p",
    },
    { model: "magi-2", startImage: first, aspectRatio: "auto" },
    {
      model: "magi-2",
      referenceVideos: ["https://example.com/v.mp4"],
      referenceVideoSeconds: [31],
    },
    {
      model: "happywan",
      startImage: first,
      referenceAudios: ["https://example.com/a.mp3"],
      referenceAudioSeconds: [3],
    },
    {
      model: "seedance-2.0",
      referenceVideos: ["https://example.com/v.mp4"],
      referenceVideoSeconds: [5],
    },
    { model: "happy-horse", referenceAssets: ["asset://private"] },
    { model: "happy-horse", prompt: "a".repeat(2501) },
    { model: "grok-imagine-video-1.5", prompt: "x".repeat(4097) },
    { model: "kling-v3-pro", prompt: "x".repeat(2501) },
    {
      model: "magi-2",
      referenceVideos: ["https://example.com/clip.webm"],
      referenceVideoSeconds: [4],
    },
    {
      model: "happywan",
      referenceAudios: ["https://example.com/clip.m4a"],
      referenceAudioSeconds: [2],
    },
    { model: "__proto__" },
  ] satisfies Partial<GenerateVideoParams>[])(
    "rejects unsupported combinations before submitting $model",
    (params) => {
      expect(() => assertFalVideoRequest({ prompt, ...params })).toThrow();
    },
  );

  it.each([
    ["seedance-2.6", "bytedance/seedance-2.6"],
    ["seedance-2.6-flash", "bytedance/seedance-2.6/flash"],
  ] as const)("sends %s frames with the source ratio and keeps other ratios", (model, base) => {
    const request = { model, prompt: "A fox", aspectRatio: "16:9", resolution: "1080p" } as const;
    const startImage = "https://img.example/start.png";
    const endImage = "https://img.example/end.png";
    expect(buildFalVideoRequest({ ...request, startImage, endImage })).toMatchObject({
      endpoint: `${base}/image-to-video`,
      input: { aspect_ratio: "auto", image_url: startImage, end_image_url: endImage },
    });
    expect(buildFalVideoRequest(request)).toMatchObject({
      endpoint: `${base}/text-to-video`,
      input: { aspect_ratio: "16:9", resolution: "1080p", duration: "5" },
    });
    expect(
      buildFalVideoRequest({
        ...request,
        videoInputMode: "reference",
        referenceImages: [startImage, endImage],
      }),
    ).toMatchObject({
      endpoint: `${base}/reference-to-video`,
      input: { aspect_ratio: "16:9", image_urls: [startImage, endImage] },
    });
  });
});
