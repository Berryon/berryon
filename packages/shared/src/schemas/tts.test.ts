import { describe, expect, it } from "vitest";
import {
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  TTS_TEXT_MAX,
  TTS_VOICES,
  type TtsGenerateResult,
  type TtsVoiceId,
  ttsGenerateSchema,
} from "./tts";

describe("TTS voice contract", () => {
  it("exposes unique voices with non-empty labels", () => {
    expect(TTS_VOICES).toHaveLength(7);
    expect(new Set(TTS_VOICES.map((voice) => voice.id)).size).toBe(TTS_VOICES.length);
    for (const voice of TTS_VOICES) {
      expect(voice.id.length).toBeGreaterThan(0);
      expect(voice.label.length).toBeGreaterThan(0);
    }
  });

  it("accepts every advertised voice id", () => {
    for (const voice of TTS_VOICES) {
      const parsed = ttsGenerateSchema.parse({ text: "Hello", voiceId: voice.id });
      expect(parsed.voiceId).toBe(voice.id satisfies TtsVoiceId);
    }
  });
});

describe("ttsGenerateSchema", () => {
  it("defaults to the American female voice at normal speed", () => {
    expect(ttsGenerateSchema.parse({ text: "Hello" })).toEqual({
      text: "Hello",
      voiceId: "af_heart",
      speed: 1,
    });
  });

  it("trims the text before checking the 1..1000 length window", () => {
    expect(ttsGenerateSchema.parse({ text: "  a line  " }).text).toBe("a line");
    expect(ttsGenerateSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(ttsGenerateSchema.safeParse({ text: "" }).success).toBe(false);
    expect(ttsGenerateSchema.safeParse({ text: "x".repeat(1000) }).success).toBe(true);
    expect(ttsGenerateSchema.safeParse({ text: "x".repeat(1001) }).success).toBe(false);
  });

  it("rejects unknown voices and out-of-range speeds", () => {
    expect(ttsGenerateSchema.safeParse({ text: "Hi", voiceId: "af_unknown" }).success).toBe(false);
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: 0.49 }).success).toBe(false);
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: 1.51 }).success).toBe(false);
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: 0.5 }).success).toBe(true);
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: 1.5 }).success).toBe(true);
  });

  it("keeps the shared speed bounds identical to the accepted contract window", () => {
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: TTS_SPEED_MIN }).success).toBe(true);
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: TTS_SPEED_MAX }).success).toBe(true);
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: TTS_SPEED_MIN - 0.01 }).success).toBe(
      false,
    );
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: TTS_SPEED_MAX + 0.01 }).success).toBe(
      false,
    );
    // ReferenceApp exposes a 2x control; the Berryon provider contract does not, so 2x must stay invalid.
    expect(ttsGenerateSchema.safeParse({ text: "Hi", speed: 2 }).success).toBe(false);
    expect(TTS_TEXT_MAX).toBe(1000);
  });

  it("accepts an optional idempotency request key and rejects an empty one", () => {
    expect(ttsGenerateSchema.parse({ text: "Hi" }).requestKey).toBeUndefined();
    expect(ttsGenerateSchema.parse({ text: "Hi", requestKey: "req-123" }).requestKey).toBe(
      "req-123",
    );
    expect(ttsGenerateSchema.safeParse({ text: "Hi", requestKey: "   " }).success).toBe(false);
    expect(ttsGenerateSchema.safeParse({ text: "Hi", requestKey: "x".repeat(129) }).success).toBe(
      false,
    );
  });

  it("rejects unknown fields instead of silently dropping them", () => {
    expect(ttsGenerateSchema.safeParse({ text: "Hi", lang: "en" }).success).toBe(false);
  });

  it("round-trips the canvas voiceover asset result", () => {
    const result: TtsGenerateResult = {
      assetId: "6f1d9a2e-4b1c-4f8e-9c3d-2a5b7e1f0d44",
      url: "https://img.berryon.art/assets/user/tts-1700000000000-abcd1234.wav",
      title: "tts-af_heart.wav",
      mimeType: "audio/wav",
      durationSeconds: 2.5,
    };
    expect(Object.keys(result).sort()).toEqual([
      "assetId",
      "durationSeconds",
      "mimeType",
      "title",
      "url",
    ]);
    expect({ ...result, durationSeconds: null } satisfies TtsGenerateResult).toMatchObject({
      durationSeconds: null,
    });
  });
});
