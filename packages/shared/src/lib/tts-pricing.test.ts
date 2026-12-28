import { expect, it } from "vitest";
import { audioGenerateSchema } from "../schemas/tts";
import { quoteAudioClipMicroUsd, quoteTtsMicroUsd } from "./tts-pricing";

it.each([
  ["kokoro", 0, 0, 0, 0],
  ["kokoro", 1, 1, 1_000, 1_200],
  ["kokoro", 50, 50, 1_000, 1_200],
  ["kokoro", 51.9, 51, 1_020, 1_224],
  ["kokoro", 1_001, 1_000, 20_000, 24_000],
  ["elevenlabs-v4", 10, 10, 1_000, 1_200],
  ["elevenlabs-v4", 11, 11, 1_100, 1_320],
  ["elevenlabs-v4", 5_001, 5_000, 500_000, 600_000],
  ["minimax-speech-2.8", 11, 11, 1_100, 1_320],
  ["minimax-speech-2.8", Number.MAX_VALUE, 10_000, 1_000_000, 1_200_000],
] as const)(
  "quotes %s at length %s in whole micro-USD",
  (modelId, textLength, charCount, supplierMicroUsd, microUsd) => {
    expect(quoteTtsMicroUsd({ modelId, textLength })).toEqual({
      modelId,
      charCount,
      supplierPerCharMicroUsd: modelId === "kokoro" ? 20 : 100,
      supplierMicroUsd,
      microUsd,
    });
  },
);

it.each([NaN, Infinity, -Infinity, -1, 0.99])("normalizes %s to an empty request", (textLength) => {
  expect(quoteTtsMicroUsd({ modelId: "kokoro", textLength })).toMatchObject({
    charCount: 0,
    supplierMicroUsd: 0,
    microUsd: 0,
  });
});

it("prices music per request and effects by requested seconds", () => {
  expect(quoteAudioClipMicroUsd("music", 30)).toEqual({ supplierMicroUsd: 62500, microUsd: 75000 });
  expect(quoteAudioClipMicroUsd("effect", 22)).toEqual({
    supplierMicroUsd: 44000,
    microUsd: 52800,
  });
  const effect = {
    model: "effect",
    text: "rain",
    requestKey: "abc",
    durationSeconds: 22,
    approvedMicroUsd: 52800,
  };
  expect(audioGenerateSchema.safeParse(effect).success).toBe(true);
  for (const patch of [
    { durationSeconds: 23 },
    { durationSeconds: 1.1 },
    { instrumental: true },
    { requestKey: "" },
    { approvedMicroUsd: undefined },
    { model: "music" },
  ]) {
    expect(audioGenerateSchema.safeParse({ ...effect, ...patch }).success).toBe(false);
  }
  expect(audioGenerateSchema.safeParse({ text: "hello" }).success).toBe(true);
});
