import { applyUsageMarkupMicroUsd } from "../config/pricing";
import { getTtsModelConfig, type TtsModelId } from "../schemas/tts";

/** Supplier list cost on fal.ai in micro-USD per character ($0.02/1k Kokoro, $0.10/1k ElevenLabs v4 & MiniMax Speech 2.8 HD). */
export const TTS_SUPPLIER_MICRO_USD_PER_CHAR: Record<TtsModelId, number> = {
  kokoro: 20,
  "elevenlabs-v4": 100,
  "minimax-speech-2.8": 100,
};

/** Minimum supplier floor ($0.001 = 1,000 micro-USD) for non-empty synthesis requests. */
export const TTS_MIN_SUPPLIER_MICRO_USD = 1_000;

export interface TtsPriceQuote {
  modelId: TtsModelId;
  charCount: number;
  supplierPerCharMicroUsd: number;
  supplierMicroUsd: number;
  microUsd: number;
}

/**
 * Compute supplier cost and marked-up user charge in whole micro-USD for a TTS request.
 */
export function quoteTtsMicroUsd(input: {
  modelId: TtsModelId;
  textLength: number;
}): TtsPriceQuote {
  const model = getTtsModelConfig(input.modelId);
  const charCount = Number.isFinite(input.textLength)
    ? Math.max(0, Math.min(model.maxText, Math.trunc(input.textLength)))
    : 0;
  const supplierPerCharMicroUsd = TTS_SUPPLIER_MICRO_USD_PER_CHAR[model.id];
  const supplierMicroUsd =
    charCount === 0 ? 0 : Math.max(TTS_MIN_SUPPLIER_MICRO_USD, charCount * supplierPerCharMicroUsd);
  return {
    modelId: model.id,
    charCount,
    supplierPerCharMicroUsd,
    supplierMicroUsd,
    microUsd: applyUsageMarkupMicroUsd(supplierMicroUsd),
  };
}

export const AUDIO_CLIP_RATES = {
  music: {
    perGeneration: 62_500,
    source: "https://apimart.ai/model/music-api",
    checked: "2026-12-27",
  },
  effect: {
    perSecond: 2_000,
    source: "https://fal.ai/models/fal-ai/elevenlabs/sound-effects/v2/api",
    checked: "2026-12-27",
  },
} as const;

export function quoteAudioClipMicroUsd(model: keyof typeof AUDIO_CLIP_RATES, seconds: number) {
  const supplierMicroUsd =
    model === "music"
      ? AUDIO_CLIP_RATES.music.perGeneration
      : AUDIO_CLIP_RATES.effect.perSecond * seconds;
  return { supplierMicroUsd, microUsd: applyUsageMarkupMicroUsd(supplierMicroUsd) };
}
