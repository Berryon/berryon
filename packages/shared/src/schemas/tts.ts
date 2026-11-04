import { z } from "zod";

/**
 * Text-to-speech contract shared by the API and the canvas voiceover UI.
 *
 * The provider (fal Kokoro) accepts a single English text prompt plus a curated voice id and a
 * speed multiplier. The voices below are the only ones the product exposes, so the API validates
 * against the same list the UI renders.
 */
export const TTS_VOICES = [
  { id: "af_heart", label: "Heart (F)" },
  { id: "af_bella", label: "Bella (F)" },
  { id: "af_nicole", label: "Nicole (F)" },
  { id: "am_michael", label: "Michael (M)" },
  { id: "am_puck", label: "Puck (M)" },
  { id: "bf_emma", label: "Emma (F, UK)" },
  { id: "bm_george", label: "George (M, UK)" },
] as const;

export type TtsVoiceId = (typeof TTS_VOICES)[number]["id"];

const TTS_VOICE_IDS = TTS_VOICES.map((voice) => voice.id) as [TtsVoiceId, ...TtsVoiceId[]];

/**
 * Provider-supported speed multiplier bounds. Every TTS entry point (canvas timeline panel,
 * audio node panel, client clamp, shared contract) must derive from these two values: the Kokoro
 * provider rejects speeds outside this window, so a UI slider allowed to exceed it would offer a
 * selection the API can never accept.
 */
export const TTS_SPEED_MIN = 0.5;
export const TTS_SPEED_MAX = 1.5;

/** Maximum TTS script length accepted by the contract and counted by both panels. */
export const TTS_TEXT_MAX = 1000;

export const ttsGenerateSchema = z.strictObject({
  text: z.string().trim().min(1).max(TTS_TEXT_MAX),
  voiceId: z.enum(TTS_VOICE_IDS).default("af_heart"),
  speed: z.number().min(TTS_SPEED_MIN).max(TTS_SPEED_MAX).default(1),
  /**
   * Client-generated idempotency key for one logical generation attempt. Retries of the same
   * request reuse it so the server can replay the stored asset instead of paying the provider twice.
   */
  requestKey: z.string().trim().min(1).max(128).optional(),
});

export type TtsGenerateInput = z.infer<typeof ttsGenerateSchema>;

/**
 * Result of a successful TTS generation: a stored audio asset the caller can attach to the canvas.
 * `durationSeconds` is parsed from the WAV header and is null when the file is not a readable WAV.
 */
export interface TtsGenerateResult {
  assetId: string;
  url: string;
  title: string;
  mimeType: string;
  durationSeconds: number | null;
}
