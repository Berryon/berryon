import { describe, expect, it } from "vitest";
import {
  defaultTtsVoiceId,
  TTS_MODELS,
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  TTS_TEXT_MAX,
  TTS_VOICES,
  TTS_VOICES_BY_MODEL,
  type TtsGenerateResult,
  type TtsVoiceId,
  ttsGenerateSchema,
  ttsVoiceIdsForModel,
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
  it("defaults to Kokoro + the American female voice at normal speed", () => {
    expect(ttsGenerateSchema.parse({ text: "Hello" })).toEqual({
      model: "kokoro",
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

describe("multi-model TTS contract", () => {
  it("keeps Kokoro as the default and exposes three models", () => {
    expect(TTS_MODELS.map((model) => model.id)).toEqual([
      "kokoro",
      "elevenlabs-v4",
      "minimax-speech-2.8",
    ]);
    expect(defaultTtsVoiceId("kokoro")).toBe("af_heart");
    expect(defaultTtsVoiceId("elevenlabs-v4")).toBe("Rachel");
    expect(defaultTtsVoiceId("minimax-speech-2.8")).toBe("Wise_Woman");
    // The legacy Kokoro export stays exactly the seven historical voices.
    expect(TTS_VOICES_BY_MODEL.kokoro).toBe(TTS_VOICES);
  });

  it("exposes unique, non-empty curated voices per model", () => {
    for (const model of TTS_MODELS) {
      const voices = TTS_VOICES_BY_MODEL[model.id];
      expect(voices.length).toBeGreaterThan(0);
      expect(new Set(voices.map((voice) => voice.id)).size).toBe(voices.length);
      for (const voice of voices) {
        expect(voice.id.length).toBeGreaterThan(0);
        expect(voice.label.length).toBeGreaterThan(0);
      }
    }
    expect(ttsVoiceIdsForModel("elevenlabs-v4")).toContain("Aria");
    expect(ttsVoiceIdsForModel("elevenlabs-v4")).toContain("Rachel");
    expect(ttsVoiceIdsForModel("minimax-speech-2.8")).toContain("Wise_Woman");
    expect(ttsVoiceIdsForModel("minimax-speech-2.8")).toContain("Deep_Voice_Man");
  });

  it("accepts each model's curated voices and rejects cross-model voices", () => {
    for (const model of TTS_MODELS) {
      for (const voice of TTS_VOICES_BY_MODEL[model.id]) {
        expect(
          ttsGenerateSchema.safeParse({ model: model.id, text: "Hi", voiceId: voice.id }).success,
        ).toBe(true);
      }
    }
    expect(
      ttsGenerateSchema.safeParse({ model: "elevenlabs-v4", text: "Hi", voiceId: "af_heart" })
        .success,
    ).toBe(false);
    expect(
      ttsGenerateSchema.safeParse({ model: "minimax-speech-2.8", text: "Hi", voiceId: "Aria" })
        .success,
    ).toBe(false);
    expect(
      ttsGenerateSchema.safeParse({ model: "kokoro", text: "Hi", voiceId: "Wise_Woman" }).success,
    ).toBe(false);
  });

  it("enforces the per-model script limits", () => {
    expect(
      ttsGenerateSchema.safeParse({
        model: "elevenlabs-v4",
        text: "x".repeat(5000),
        voiceId: "Aria",
      }).success,
    ).toBe(true);
    expect(
      ttsGenerateSchema.safeParse({
        model: "elevenlabs-v4",
        text: "x".repeat(5001),
        voiceId: "Aria",
      }).success,
    ).toBe(false);
    expect(
      ttsGenerateSchema.safeParse({
        model: "minimax-speech-2.8",
        text: "x".repeat(10000),
        voiceId: "Wise_Woman",
      }).success,
    ).toBe(true);
    expect(
      ttsGenerateSchema.safeParse({
        model: "minimax-speech-2.8",
        text: "x".repeat(10001),
        voiceId: "Wise_Woman",
      }).success,
    ).toBe(false);
    expect(ttsGenerateSchema.safeParse({ text: "x".repeat(1001) }).success).toBe(false);
  });

  it("rejects unknown models", () => {
    expect(
      ttsGenerateSchema.safeParse({ model: "elevenlabs-v5", text: "Hi", voiceId: "Aria" }).success,
    ).toBe(false);
  });
});
