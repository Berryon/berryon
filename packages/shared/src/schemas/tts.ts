import { z } from "zod";

/**
 * Text-to-speech contract shared by the API and the canvas voiceover UI.
 *
 * Three provider families are exposed. Kokoro stays the default for backward compatibility, so a
 * request that only sends `{ text, voiceId, speed }` keeps working unchanged. The API validates the
 * voice against the selected model's curated list and maps the contract to one fal endpoint.
 */

export const TTS_MODELS = [
  { id: "kokoro", label: "Kokoro", maxText: 1000, supportsSpeed: true },
  { id: "elevenlabs-v4", label: "ElevenLabs v4", maxText: 5000, supportsSpeed: false },
  { id: "minimax-speech-2.8", label: "MiniMax Speech 2.8 HD", maxText: 10000, supportsSpeed: true },
] as const;

export type TtsModelConfig = (typeof TTS_MODELS)[number];
export type TtsModelId = TtsModelConfig["id"];

export const TTS_MODEL_IDS = ["kokoro", "elevenlabs-v4", "minimax-speech-2.8"] as const;

export const ttsModelSchema = z.enum(TTS_MODEL_IDS);

/** Kokoro voices. This keeps its historical export name and seven-voice list unchanged. */
export const TTS_VOICES = [
  { id: "af_heart", label: "Heart (F)" },
  { id: "af_bella", label: "Bella (F)" },
  { id: "af_nicole", label: "Nicole (F)" },
  { id: "am_michael", label: "Michael (M)" },
  { id: "am_puck", label: "Puck (M)" },
  { id: "bf_emma", label: "Emma (F, UK)" },
  { id: "bm_george", label: "George (M, UK)" },
] as const;

/**
 * ElevenLabs v4 voices. The fal endpoint documents these names in its request schema; the classic
 * ElevenLabs presets Adam/Bella/Josh are not in that documented set, so they are not exposed until
 * they are verified against the endpoint.
 */
export const TTS_VOICES_ELEVENLABS = [
  { id: "Aria", label: "Aria" },
  { id: "Rachel", label: "Rachel" },
  { id: "Charlotte", label: "Charlotte" },
  { id: "Sarah", label: "Sarah" },
  { id: "Laura", label: "Laura" },
  { id: "Charlie", label: "Charlie" },
  { id: "George", label: "George" },
  { id: "Liam", label: "Liam" },
  { id: "Alice", label: "Alice" },
  { id: "Jessica", label: "Jessica" },
  { id: "Brian", label: "Brian" },
  { id: "Daniel", label: "Daniel" },
] as const;

/** MiniMax Speech 2.8 HD voice ids documented by the fal endpoint schema. */
export const TTS_VOICES_MINIMAX = [
  { id: "Wise_Woman", label: "Wise Woman" },
  { id: "Friendly_Person", label: "Friendly Person" },
  { id: "Deep_Voice_Man", label: "Deep Voice Man" },
  { id: "Calm_Woman", label: "Calm Woman" },
  { id: "Casual_Guy", label: "Casual Guy" },
  { id: "Lively_Girl", label: "Lively Girl" },
  { id: "Patient_Man", label: "Patient Man" },
  { id: "Young_Knight", label: "Young Knight" },
  { id: "Determined_Man", label: "Determined Man" },
  { id: "Lovely_Girl", label: "Lovely Girl" },
  { id: "Elegant_Man", label: "Elegant Man" },
  { id: "Inspirational_girl", label: "Inspirational Girl" },
] as const;

export const TTS_VOICES_BY_MODEL = {
  "elevenlabs-v4": TTS_VOICES_ELEVENLABS,
  "minimax-speech-2.8": TTS_VOICES_MINIMAX,
  kokoro: TTS_VOICES,
} as const;

export type TtsVoiceList = (typeof TTS_VOICES_BY_MODEL)[TtsModelId];
export type TtsVoiceId = (typeof TTS_VOICES)[number]["id"];

/** Default voice per model: Kokoro keeps af_heart, new models use their provider defaults. */
const TTS_DEFAULT_VOICE_ID: Record<TtsModelId, string> = {
  "elevenlabs-v4": "Rachel",
  "minimax-speech-2.8": "Calm_Woman",
  kokoro: "af_heart",
};

export function getTtsModelConfig(model: TtsModelId): TtsModelConfig {
  return TTS_MODELS.find((entry) => entry.id === model) ?? TTS_MODELS[0];
}

export function listTtsVoices(model: TtsModelId = "kokoro"): TtsVoiceList {
  return TTS_VOICES_BY_MODEL[model];
}

export function defaultTtsVoiceId(model: TtsModelId): string {
  return TTS_DEFAULT_VOICE_ID[model];
}

export function ttsVoiceIdsForModel(model: TtsModelId): readonly string[] {
  return listTtsVoices(model).map((voice) => voice.id);
}

/**
 * Provider-supported speed multiplier bounds. Every TTS entry point (canvas timeline panel,
 * audio node panel, client clamp, shared contract) must derive from these two values: the Kokoro
 * provider rejects speeds outside this window, so a UI slider allowed to exceed it would offer a
 * selection the API can never accept.
 */
export const TTS_SPEED_MIN = 0.5;
export const TTS_SPEED_MAX = 1.5;

/** Maximum Kokoro script length; kept for existing callers that import the legacy constant. */
export const TTS_TEXT_MAX = 1000;

/** Hard contract ceiling across every model (MiniMax Speech 2.8 HD). */
export const TTS_TEXT_MAX_GLOBAL = 10000;

export const ttsGenerateSchema = z
  .strictObject({
    /** Omitted means Kokoro, so existing clients keep their exact request shape. */
    model: ttsModelSchema.default("kokoro"),
    text: z.string().trim().min(1).max(TTS_TEXT_MAX_GLOBAL),
    voiceId: z.string().trim().min(1).max(128).default("af_heart"),
    speed: z.number().min(TTS_SPEED_MIN).max(TTS_SPEED_MAX).default(1),
    /**
     * Client-generated idempotency key for one logical generation attempt. Retries of the same
     * request reuse it so the server can replay the stored asset instead of paying the provider twice.
     */
    requestKey: z.string().trim().min(1).max(128).optional(),
    approvedMicroUsd: z.number().int().nonnegative().optional(),
  })
  .superRefine((value, ctx) => {
    const model = getTtsModelConfig(value.model);
    if (value.text.length > model.maxText) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${model.label} supports up to ${model.maxText} characters`,
        path: ["text"],
      });
    }
    if (!ttsVoiceIdsForModel(value.model).includes(value.voiceId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Voice ${value.voiceId} is not available for ${model.label}`,
        path: ["voiceId"],
      });
    }
  });

export type TtsGenerateInput = z.infer<typeof ttsGenerateSchema>;

/**
 * Result of a successful TTS generation: a stored audio asset the caller can attach to the canvas.
 * `durationSeconds` is parsed from the WAV header and is null when the file is not a readable WAV
 * (for example the MP3 output of the new models).
 */
export interface TtsGenerateResult {
  assetId: string;
  url: string;
  title: string;
  mimeType: string;
  durationSeconds: number | null;
}

export const AUDIO_CLIP_MODELS = {
  music: { label: "AI Music v6.1", minSeconds: 10, maxSeconds: 180, maxText: 1000 },
  effect: { label: "ElevenLabs Sound Effects v2", minSeconds: 1, maxSeconds: 22, maxText: 450 },
} as const;

function clipFields(model: keyof typeof AUDIO_CLIP_MODELS) {
  const spec = AUDIO_CLIP_MODELS[model];
  return {
    text: z.string().trim().min(1).max(spec.maxText),
    durationSeconds: z.number().int().min(spec.minSeconds).max(spec.maxSeconds),
    requestKey: z.string().trim().min(1).max(128),
    approvedMicroUsd: z.number().int().nonnegative(),
  };
}

export const audioClipSchema = z.discriminatedUnion("model", [
  z.strictObject({ model: z.literal("music"), ...clipFields("music"), instrumental: z.boolean() }),
  z.strictObject({ model: z.literal("effect"), ...clipFields("effect") }),
]);

export const audioGenerateSchema = z.union([ttsGenerateSchema, audioClipSchema]);
export type AudioClipRequest = z.infer<typeof audioClipSchema>;
export type AudioClipInput =
  | Omit<Extract<AudioClipRequest, { model: "music" }>, "requestKey">
  | Omit<Extract<AudioClipRequest, { model: "effect" }>, "requestKey">;
