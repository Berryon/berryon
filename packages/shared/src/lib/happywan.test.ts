import { describe, expect, it } from "vitest";
import {
  assertHappyWanGeneration,
  buildHappyWanApimartBody,
  HAPPYWAN_MODEL_ID,
  HAPPYWAN_PRIME_MODEL_ID,
  HappyWanRequestError,
} from "./happywan";
import { quoteVideoMicroUsd } from "./quote";

describe("HappyWan contract", () => {
  it("builds text-to-video payloads for both Standard and Prime tiers", () => {
    expect(
      buildHappyWanApimartBody({
        model: HAPPYWAN_MODEL_ID,
        prompt: "A paper lantern floats down a night canal",
        duration: 45,
        resolution: "1080p",
        aspectRatio: "auto",
        generateAudio: false,
      }),
    ).toEqual({
      model: "happywan",
      prompt: "A paper lantern floats down a night canal",
      duration: 45,
      resolution: "1080P",
      aspect_ratio: "adaptive",
      audio: false,
    });

    expect(
      buildHappyWanApimartBody({
        model: HAPPYWAN_PRIME_MODEL_ID,
        prompt: "Fast street chase in the rain",
        duration: 12,
        resolution: "720p",
        aspectRatio: "21:9",
      }),
    ).toEqual({
      model: "happywan-prime",
      prompt: "Fast street chase in the rain",
      duration: 12,
      resolution: "720P",
      aspect_ratio: "21:9",
      audio: true,
    });
  });

  it("builds frame-controlled payloads for first/last frames and last-frame-only", () => {
    expect(
      buildHappyWanApimartBody({
        model: HAPPYWAN_MODEL_ID,
        prompt: "Transition from dawn to dusk",
        startImage: "https://example.com/start.jpg",
        endImage: "https://example.com/end.jpg",
        videoInputMode: "start-end",
        duration: 8,
        resolution: "720p",
        aspectRatio: "16:9",
      }),
    ).toEqual({
      model: "happywan",
      prompt: "Transition from dawn to dusk",
      duration: 8,
      resolution: "720P",
      aspect_ratio: "16:9",
      audio: true,
      generation_type: "frame",
      image_urls: ["https://example.com/start.jpg", "https://example.com/end.jpg"],
    });

    expect(
      buildHappyWanApimartBody({
        model: HAPPYWAN_MODEL_ID,
        prompt: "Zoom out to reveal the closing shot",
        endImage: "https://example.com/end.jpg",
        duration: 5,
        resolution: "720p",
        aspectRatio: "auto",
      }),
    ).toEqual({
      model: "happywan",
      prompt: "Zoom out to reveal the closing shot",
      duration: 5,
      resolution: "720P",
      aspect_ratio: "adaptive",
      audio: true,
      image_with_roles: [{ url: "https://example.com/end.jpg", role: "last_frame" }],
    });
  });

  it("sets both generation_type and omni_reference_task_type for image references", () => {
    expect(
      buildHappyWanApimartBody({
        model: HAPPYWAN_PRIME_MODEL_ID,
        prompt: "Film the character in 图1 walking down the alley",
        videoInputMode: "reference",
        referenceImages: ["https://example.com/char.jpg"],
        referenceVideos: ["https://example.com/camera.mp4"],
        referenceVideoSeconds: [6],
        referenceAudios: ["https://example.com/bgm.mp3"],
        referenceAudioSeconds: [10],
        duration: 10,
        resolution: "720p",
        aspectRatio: "16:9",
      }),
    ).toEqual({
      model: "happywan-prime",
      prompt: "Film the character in 图1 walking down the alley",
      duration: 10,
      resolution: "720P",
      aspect_ratio: "16:9",
      audio: true,
      omni_reference_task_type: "reference",
      generation_type: "reference",
      image_urls: ["https://example.com/char.jpg"],
      video_urls: ["https://example.com/camera.mp4"],
      audio_urls: ["https://example.com/bgm.mp3"],
    });
  });

  it("rejects out-of-range durations and oversized reference clip totals", () => {
    expect(() => assertHappyWanGeneration({ prompt: "Too short", duration: 1 })).toThrow(
      HappyWanRequestError,
    );
    expect(() => assertHappyWanGeneration({ prompt: "Too long", duration: 46 })).toThrow(
      HappyWanRequestError,
    );
    expect(() =>
      assertHappyWanGeneration({
        prompt: "Over reference budget",
        videoInputMode: "reference",
        referenceVideos: ["https://example.com/a.mp4", "https://example.com/b.mp4"],
        referenceVideoSeconds: [30, 20],
      }),
    ).toThrow(HappyWanRequestError);
  });

  it("quotes Standard and Prime output plus reference video seconds", () => {
    expect(
      quoteVideoMicroUsd({ modelId: "happywan", duration: 5, resolution: "720p" }).supplierMicroUsd,
    ).toBe(500_000);
    expect(
      quoteVideoMicroUsd({ modelId: "happywan", duration: 5, resolution: "1080p" })
        .supplierMicroUsd,
    ).toBe(1_000_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "happywan",
        duration: 10,
        resolution: "720p",
        referenceVideoSeconds: [8],
      }).supplierMicroUsd,
    ).toBe(1_800_000);
    expect(
      quoteVideoMicroUsd({ modelId: "happywan-prime", duration: 5, resolution: "1080p" })
        .supplierMicroUsd,
    ).toBe(1_400_000);
    expect(
      quoteVideoMicroUsd({
        modelId: "happywan-prime",
        duration: 5,
        resolution: "1080p",
        referenceVideoSeconds: [5],
      }).supplierMicroUsd,
    ).toBe(2_240_000);
  });
});
