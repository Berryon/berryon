import { describe, expect, it } from "vitest";
import { creditsFromUsdCost } from "../config/pricing-profiles";
import {
  buildMagi2ApimartBody,
  MAGI_2_MODEL_ID,
  MAGI_2_USD_PER_SECOND,
  Magi2RequestError,
  magi2ProviderBodyHasEditControls,
  referenceMediaMatchesDeclaredType,
} from "./magi-2";
import { quoteVideoCredits } from "./quote-credits";

const image = "https://img.berryon.ai/users/u/marketing-tools/uploads/frame.png";
const video = "https://img.berryon.ai/users/u/marketing-tools/uploads/move.mp4";
const audio = "https://img.berryon.ai/users/u/marketing-tools/uploads/room.mp3";

describe("MAGI-2 credits", () => {
  it("prices output seconds at the Gold list rate and rounds up to the next even credit", () => {
    expect(creditsFromUsdCost(MAGI_2_USD_PER_SECOND * 5)).toBe(54);
    expect(quoteVideoCredits({ modelId: MAGI_2_MODEL_ID, duration: 5 }).finalCredits).toBe(54);
    expect(
      quoteVideoCredits({ modelId: MAGI_2_MODEL_ID, duration: 5, resolution: "1080p" })
        .finalCredits,
    ).toBe(54);
    expect(quoteVideoCredits({ modelId: MAGI_2_MODEL_ID, duration: 4 }).finalCredits).toBe(44);
    expect(quoteVideoCredits({ modelId: MAGI_2_MODEL_ID, duration: 30 }).finalCredits).toBe(320);
  });
});

describe("MAGI-2 request mapping", () => {
  it("submits text-to-video with audio on by default and no edit controls", () => {
    const body = buildMagi2ApimartBody({
      prompt: "A red paper boat drifts along a gutter",
      duration: 5,
      aspectRatio: "16:9",
    });
    expect(body).toEqual({
      model: "magi-2",
      prompt: "A red paper boat drifts along a gutter",
      duration: 5,
      resolution: "1080p",
      generate_audio: true,
      aspect_ratio: "16:9",
    });
    expect(magi2ProviderBodyHasEditControls(body)).toBe(false);
  });

  it("keeps the same price when audio is turned off", () => {
    const silent = buildMagi2ApimartBody({
      prompt: "Rain on a window",
      duration: 8,
      aspectRatio: "9:16",
      generateAudio: false,
    });
    expect(silent.generate_audio).toBe(false);
    expect(quoteVideoCredits({ modelId: MAGI_2_MODEL_ID, duration: 8 }).finalCredits).toBe(
      quoteVideoCredits({ modelId: MAGI_2_MODEL_ID, duration: 8, resolution: "1080p" })
        .finalCredits,
    );
  });

  it("sends first and optional last frames, and rejects 21:9", () => {
    expect(
      buildMagi2ApimartBody({
        prompt: "Hold the bottle",
        duration: 5,
        aspectRatio: "auto",
        videoInputMode: "first-frame",
        startImage: image,
      }),
    ).toMatchObject({ image_urls: [image], aspect_ratio: "auto" });
    expect(
      buildMagi2ApimartBody({
        prompt: "Turn toward the second frame",
        videoInputMode: "start-end",
        startImage: image,
        endImage: `${image}?end=1`,
      }).image_urls,
    ).toHaveLength(2);
    expect(() =>
      buildMagi2ApimartBody({
        prompt: "Wide",
        aspectRatio: "21:9",
        videoInputMode: "first-frame",
        startImage: image,
      }),
    ).toThrow(Magi2RequestError);
  });

  it("marks image-only references and enforces media caps and clip length", () => {
    const body = buildMagi2ApimartBody({
      prompt: "Follow the reference camera",
      aspectRatio: "21:9",
      videoInputMode: "reference",
      referenceImages: [image],
      referenceVideos: [video],
      referenceAudios: [audio],
      referenceVideoSeconds: [8],
      referenceAudioSeconds: [12],
    });
    expect(body).toMatchObject({
      omni_reference_task_type: "reference",
      image_urls: [image],
      video_urls: [video],
      audio_urls: [audio],
      aspect_ratio: "21:9",
    });
    expect(body).not.toHaveProperty("video_url");
    expect(() =>
      buildMagi2ApimartBody({
        prompt: "Too many",
        videoInputMode: "reference",
        referenceImages: Array.from({ length: 11 }, () => image),
        referenceVideoSeconds: [],
      }),
    ).toThrow(/10 reference images/);
    expect(() =>
      buildMagi2ApimartBody({
        prompt: "Long clips",
        videoInputMode: "reference",
        referenceVideos: [video, video],
        referenceVideoSeconds: [20, 20],
      }),
    ).toThrow(/30 seconds/);
    expect(() =>
      buildMagi2ApimartBody({
        prompt: "Short clip",
        videoInputMode: "reference",
        referenceAudios: [audio],
        referenceAudioSeconds: [1],
      }),
    ).toThrow(/between 2 and 30/);
  });

  it("requires a prompt and a first frame in image mode", () => {
    expect(() => buildMagi2ApimartBody({ prompt: "   ", duration: 5 })).toThrow(
      /Prompt is required/,
    );
    expect(() =>
      buildMagi2ApimartBody({ prompt: "x".repeat(15_001), duration: 5, aspectRatio: "16:9" }),
    ).toThrow(/15000/);
    expect(() =>
      buildMagi2ApimartBody({
        prompt: "Animate",
        videoInputMode: "first-frame",
        referenceImages: [image],
      }),
    ).not.toThrow();
    expect(() =>
      buildMagi2ApimartBody({ prompt: "Animate", videoInputMode: "start-end", startImage: image }),
    ).toThrow(/first and last frame/);
  });
});

describe("MAGI-2 reference media signatures", () => {
  it("accepts declared video and audio headers and rejects a mismatch", () => {
    const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70]);
    expect(referenceMediaMatchesDeclaredType(mp4, "video/mp4")).toBe(true);
    expect(referenceMediaMatchesDeclaredType(mp4, "audio/mpeg")).toBe(false);
    expect(
      referenceMediaMatchesDeclaredType(new Uint8Array([0x49, 0x44, 0x33]), "audio/mpeg"),
    ).toBe(true);
    expect(
      referenceMediaMatchesDeclaredType(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), "video/webm"),
    ).toBe(true);
  });
});
