import { TTS_TEXT_MAX, TTS_VOICES, type TtsVoiceId } from "@repo/shared";
import { api, unwrap } from "@/lib/api";

/** Maximum voiceover text accepted by the TTS contract (single source of truth in `@repo/shared`). */
export const TTS_TEXT_LIMIT = TTS_TEXT_MAX;

export interface NodeFlowTtsVoice {
  id: TtsVoiceId;
  label: string;
}

export interface NodeFlowVoiceoverAsset {
  assetId: string;
  url: string;
  title: string;
  mimeType: string;
  durationSeconds: number | null;
}

/** The user-editable parameters of one voiceover generation attempt. */
export interface NodeFlowVoiceoverInput {
  text: string;
  voiceId: TtsVoiceId;
  speed: number;
}

/**
 * One logical capture of the generate action. Retries of the same parameters reuse its
 * `requestKey` so the server can replay the stored asset instead of paying the provider twice;
 * editing the parameters starts a new attempt.
 */
export interface NodeFlowTtsAttempt {
  signature: string;
  requestKey: string;
}

/** Voices offered by the shared TTS contract; no network needed. */
export function listNodeFlowTtsVoices(): NodeFlowTtsVoice[] {
  return TTS_VOICES.map((voice) => ({ id: voice.id, label: voice.label }));
}

/** Canonical identity of a generation attempt; any payload change means a different request. */
export function nodeFlowTtsAttemptSignature(input: NodeFlowVoiceoverInput): string {
  return JSON.stringify([input.text, input.voiceId, input.speed]);
}

/**
 * Keep the pending idempotency key when the user retries an unchanged payload (e.g. after a
 * network failure) and mint a fresh one when the payload changed. Callers clear their pending
 * attempt after a successful response or when the attempt is abandoned (panel closed, node gone).
 */
export function nextNodeFlowTtsAttempt(
  pending: NodeFlowTtsAttempt | null,
  input: NodeFlowVoiceoverInput,
  createKey: () => string = () => crypto.randomUUID(),
): NodeFlowTtsAttempt {
  const signature = nodeFlowTtsAttemptSignature(input);
  if (pending?.signature === signature) return pending;
  return { signature, requestKey: createKey() };
}

/** Generate a voiceover through the API (server stores it as an audio asset) and return it. */
export async function generateNodeFlowVoiceover(
  input: NodeFlowVoiceoverInput,
  requestKey?: string,
): Promise<NodeFlowVoiceoverAsset> {
  return unwrap(
    api.api.tts.generate.$post({
      json: requestKey ? { ...input, requestKey } : input,
    }),
  );
}
