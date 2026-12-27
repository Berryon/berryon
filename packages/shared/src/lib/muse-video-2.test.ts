import { describe, expect, it } from "vitest";
import { resolvePublicVideoInputTabs } from "../config/model-registry";
import { getProviderForModel, getVideoModelConfig } from "../config/models";
import {
  generateVideoSchema,
  generateVideoTaskSchema,
  marketingVideoGenerateSchema,
} from "../schemas/ai-image";
import {
  assertMuseVideo2Generation,
  buildMuseVideo2ApimartBody,
  buildMuseVideo2FalRequest,
  MUSE_VIDEO_2_APIMART_MODEL,
  MUSE_VIDEO_2_MODEL_ID,
  MuseVideo2RequestError,
} from "./muse-video-2";
import { quoteVideoMicroUsd } from "./quote";

const model = MUSE_VIDEO_2_MODEL_ID;
const prompt = "Track the red ball";
const image = "https://example.com/frame.png";
const audio = "https://example.com/voice.wav";
const video = "https://example.com/source.mp4";
const projectId = "00c749b0-f6ad-45c1-b2b7-ff66a6182129";
const base = { model, prompt, duration: 5, aspectRatio: "16:9" };
const common = { prompt, duration: 5, aspect_ratio: "16:9", resolution: "720p" };

describe("Meta Muse Video 2", () => {
  it("registers APIMart and exposes a single first frame independently of end frames", () => {
    expect(getProviderForModel(model)).toBe("apimart");
    const config = getVideoModelConfig(model);
    expect(config.supportsStartEndFrames).toBeFalsy();
    expect(config.supportsAudio).toBeFalsy();
    expect(config.supportedDurations).toEqual(Array.from({ length: 27 }, (_, i) => i + 4));
    expect(config.supportedResolutions).toEqual(["720p"]);
    expect(config.supportedAspectRatios).toEqual(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"]);
    expect(resolvePublicVideoInputTabs(config)).toEqual(["text", "image", "reference"]);
  });

  it("maps canvas and public first frames to image_url, keeping text free of media keys", () => {
    for (const request of [{ prompt }, { prompt, videoInputMode: "first-frame" }])
      expect(buildMuseVideo2FalRequest(request)).toEqual({
        endpoint: "meta/muse-video-2/text-to-video",
        input: common,
      });
    for (const request of [
      { ...base, startImage: image },
      { ...base, videoInputMode: "first-frame", referenceImages: [image] },
    ]) {
      expect(marketingVideoGenerateSchema.safeParse(request).success).toBe(true);
      expect(buildMuseVideo2FalRequest(request)).toEqual({
        endpoint: "meta/muse-video-2/image-to-video",
        input: { ...common, image_url: image },
      });
    }
  });

  it("routes reference media without video, including voice-only and untrimmed audio", () => {
    expect(buildMuseVideo2FalRequest({ ...base, referenceImages: [image] })).toEqual({
      endpoint: "meta/muse-video-2/reference-to-video",
      input: { ...common, reference_image_urls: [image] },
    });
    for (const referenceAudioSeconds of [undefined, [0.5, 50]]) {
      const request = { ...base, referenceAudios: [audio, audio], referenceAudioSeconds };
      expect(generateVideoSchema.safeParse({ ...request, projectId }).success).toBe(true);
      expect(buildMuseVideo2FalRequest(request)).toEqual({
        endpoint: "meta/muse-video-2/reference-to-video",
        input: { ...common, reference_audio_urls: [audio, audio] },
      });
    }
  });

  it("routes mixed inputs to video-to-video in order, with no internal billing fields", () => {
    const request = {
      ...base,
      prompt: " {{Image 2}} then {{Image 1}} @Video1 @Audio1 ",
      videoInputMode: "reference",
      referenceImages: [image, `${image}?2`],
      referenceVideos: [video, `${video}?2`],
      referenceAudios: [audio],
      referenceVideoSeconds: [4.25, 25.75],
      duration: 30,
      aspectRatio: "21:9",
    };
    expect(buildMuseVideo2FalRequest(generateVideoTaskSchema.parse(request))).toEqual({
      endpoint: "meta/muse-video-2/video-to-video",
      input: {
        resolution: "720p",
        duration: 30,
        aspect_ratio: "21:9",
        prompt: "@Image2 then @Image1 @Video1 @Audio1",
        reference_image_urls: request.referenceImages,
        video_urls: request.referenceVideos,
        reference_audio_urls: request.referenceAudios,
      },
    });
  });

  it("builds APIMart bodies for text, first-frame, reference, and video-to-video modes", () => {
    expect(buildMuseVideo2ApimartBody({ prompt })).toEqual({
      model: MUSE_VIDEO_2_APIMART_MODEL,
      generation_type: "text_to_video",
      prompt,
      duration: 5,
      resolution: "720p",
      aspect_ratio: "16:9",
    });
    for (const request of [
      { ...base, startImage: image },
      { ...base, videoInputMode: "first-frame", referenceImages: [image] },
    ]) {
      expect(buildMuseVideo2ApimartBody(request)).toEqual({
        model: MUSE_VIDEO_2_APIMART_MODEL,
        generation_type: "first_frame",
        prompt,
        duration: 5,
        resolution: "720p",
        aspect_ratio: "16:9",
        first_frame_image: image,
      });
    }
    expect(
      buildMuseVideo2ApimartBody({ ...base, referenceImages: [image], referenceAudios: [audio] }),
    ).toEqual({
      model: MUSE_VIDEO_2_APIMART_MODEL,
      generation_type: "reference",
      prompt,
      duration: 5,
      resolution: "720p",
      aspect_ratio: "16:9",
      image_urls: [image],
      audio_urls: [audio],
    });
    expect(
      buildMuseVideo2ApimartBody({
        ...base,
        prompt: " {{Image 2}} then {{Image 1}} @Video1 @Audio1 ",
        videoInputMode: "reference",
        referenceImages: [image, `${image}?2`],
        referenceVideos: [video, `${video}?2`],
        referenceAudios: [audio],
        referenceVideoSeconds: [4.25, 25.75],
        duration: 30,
        aspectRatio: "21:9",
      }),
    ).toEqual({
      model: MUSE_VIDEO_2_APIMART_MODEL,
      generation_type: "video_to_video",
      prompt: "@Image2 then @Image1 @Video1 @Audio1",
      duration: 30,
      resolution: "720p",
      aspect_ratio: "21:9",
      image_urls: [image, `${image}?2`],
      video_urls: [video, `${video}?2`],
      audio_urls: [audio],
    });
  });

  it("accepts the media limits simultaneously, including a 30-second input total", () => {
    const max = {
      ...base,
      duration: 4,
      referenceImages: Array(20).fill(image),
      referenceVideos: Array(5).fill(video),
      referenceVideoSeconds: [4, 4, 4, 4, 14],
      referenceAudios: Array(5).fill(audio),
    };
    expect(assertMuseVideo2Generation(max)).toBe("video");
    expect(marketingVideoGenerateSchema.safeParse(max).success).toBe(true);
    expect(generateVideoSchema.safeParse({ ...max, projectId }).success).toBe(true);
  });

  it.each([
    { prompt: "  " },
    { prompt: "A".repeat(20_001) },
    { resolution: "1080p" },
    { aspectRatio: "auto" },
    { duration: 3 },
    { duration: 4.5 },
    { duration: 31 },
    { generateAudio: false },
    { audio: true },
    { videoInputMode: "start-end", startImage: image, endImage: image },
    { endImage: image },
    { videoInputMode: "reference" },
    { startImage: image, referenceAudios: [audio] },
    { videoInputMode: "first-frame", referenceImages: [image, image] },
    { referenceImages: Array(21).fill(image) },
    { referenceAudios: Array(6).fill(audio) },
    { referenceAudios: [audio], referenceAudioSeconds: [0] },
    { referenceVideos: Array(6).fill(video), referenceVideoSeconds: Array(6).fill(4) },
    { referenceVideos: [video] },
    { referenceVideoSeconds: [4] },
    { referenceVideos: [video], referenceVideoSeconds: [3.999] },
    { referenceVideos: [video, video], referenceVideoSeconds: [30] },
    { referenceVideos: [video, video], referenceVideoSeconds: [4, 26.001] },
  ])(
    "rejects unsupported settings in all three schemas and in the adapter (case %#)",
    (changes) => {
      const request = { ...base, ...changes };
      expect(generateVideoSchema.safeParse({ ...request, projectId }).success).toBe(false);
      expect(generateVideoTaskSchema.safeParse(request).success).toBe(false);
      expect(marketingVideoGenerateSchema.safeParse(request).success).toBe(false);
      expect(() => buildMuseVideo2FalRequest(request)).toThrow(MuseVideo2RequestError);
      expect(() => buildMuseVideo2ApimartBody(request)).toThrow(MuseVideo2RequestError);
    },
  );

  it("rejects server-only private avatar assets for this provider", () => {
    expect(
      generateVideoTaskSchema.safeParse({ ...base, referenceAssets: ["asset://asset-1"] }).success,
    ).toBe(false);
  });

  it.each([
    [undefined, [], 75_000, 90_000],
    [4, [], 60_000, 72_000],
    [5, [4.25, 5.125], 215_625, 258_750],
    [30, [4, 4, 4, 4, 14], 900_000, 1_080_000],
  ] as const)(
    "quotes output and summed input seconds with one markup (case %#)",
    (duration, referenceVideoSeconds, supplierMicroUsd, microUsd) => {
      const regular = quoteVideoMicroUsd({ modelId: model, duration, referenceVideoSeconds });
      expect(regular).toMatchObject({
        supplierMicroUsd,
        microUsd,
        breakdown: { baseMicroUsd: 15_000, multiplier: 1, quantity: supplierMicroUsd / 15_000 },
      });
    },
  );
});
