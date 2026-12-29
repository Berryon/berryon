import { z } from "zod";
import {
  AUDIO_CLIP_MODELS,
  defaultTtsVoiceId,
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  ttsModelSchema,
  ttsVoiceIdsForModel,
} from "./tts";

const clipSeconds = (model: keyof typeof AUDIO_CLIP_MODELS) =>
  z
    .number()
    .int()
    .min(AUDIO_CLIP_MODELS[model].minSeconds)
    .max(AUDIO_CLIP_MODELS[model].maxSeconds);

export const nodeFlowVoiceSchema = z.strictObject({
  model: ttsModelSchema,
  voiceId: z.string().min(1).max(128),
  speed: z.number().min(TTS_SPEED_MIN).max(TTS_SPEED_MAX),
});
export type NodeFlowVoice = z.infer<typeof nodeFlowVoiceSchema>;

export const DEFAULT_FILM_VOICE: NodeFlowVoice = {
  model: "minimax-speech-2.8",
  voiceId: defaultTtsVoiceId("minimax-speech-2.8"),
  speed: 1,
};

export function isNodeFlowVoiceAvailable({ model, voiceId }: NodeFlowVoice) {
  return ttsVoiceIdsForModel(model).includes(voiceId);
}

export const nodeFlowMusicSchema = z.strictObject({
  durationSeconds: clipSeconds("music"),
  instrumental: z.boolean(),
});
export type NodeFlowMusic = z.infer<typeof nodeFlowMusicSchema>;

export const nodeFlowAudioDraftSchema = z.discriminatedUnion("mode", [
  nodeFlowVoiceSchema.extend({ mode: z.literal("voice") }),
  nodeFlowMusicSchema.extend({ mode: z.literal("music") }),
  z.strictObject({ mode: z.literal("effect"), durationSeconds: clipSeconds("effect") }),
]);
export type NodeFlowAudioDraft = z.infer<typeof nodeFlowAudioDraftSchema>;
