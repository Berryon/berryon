import { listTtsVoices, type NodeFlowVoice, TTS_MODEL_IDS, type TtsVoiceList } from "@repo/shared";

type Translate = (key: string, options?: Record<string, unknown>) => string;
export type NodeFlowVoiceGender = "female" | "male";

const FEMALE = new Set([
  "af_heart",
  "af_bella",
  "af_nicole",
  "bf_emma",
  "Aria",
  "Rachel",
  "Charlotte",
  "Sarah",
  "Laura",
  "Alice",
  "Jessica",
  "Wise_Woman",
  "Calm_Woman",
  "Lively_Girl",
  "Lovely_Girl",
  "Inspirational_girl",
]);
const NEUTRAL = new Set(["Friendly_Person"]);

export function listCuratedVoices() {
  return TTS_MODEL_IDS.flatMap((model) =>
    (listTtsVoices(model) as TtsVoiceList).map(({ id, label }) => ({ model, id, label })),
  );
}

export function nodeFlowVoiceLabel(t: Translate, voiceId: string, fallback = voiceId) {
  return t(`voices.${voiceId}`, { defaultValue: fallback });
}

export function nodeFlowVoiceGender(voiceId: string): NodeFlowVoiceGender | null {
  if (NEUTRAL.has(voiceId)) return null;
  return FEMALE.has(voiceId) ? "female" : "male";
}

export function nodeFlowVoiceSample({ model, voiceId }: NodeFlowVoice, language = "en") {
  if (model !== "minimax-speech-2.8") return;
  return `/audio/voices/${language.startsWith("zh") ? "zh" : "en"}/${voiceId}.mp3`;
}
