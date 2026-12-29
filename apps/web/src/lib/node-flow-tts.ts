import {
  type AudioClipInput,
  audioClipSchema,
  defaultTtsVoiceId,
  getTtsModelConfig,
  listTtsVoices,
  quoteTtsMicroUsd,
  TTS_MODELS,
  TTS_TEXT_MAX,
  type TtsModelId,
  type TtsVoiceList,
} from "@repo/shared";
import { z } from "zod";
import { quietApi, unwrap } from "@/lib/api";
import { accountRequest } from "@/lib/auth-client";
import { isBillingEnabled } from "@/lib/billing-mode";

/** Legacy Kokoro script limit, kept for callers that still import the single-model constant. */
export const TTS_TEXT_LIMIT = TTS_TEXT_MAX;

export interface NodeFlowTtsModel {
  id: TtsModelId;
  label: string;
  maxText: number;
  supportsSpeed: boolean;
}

export interface NodeFlowTtsVoice {
  id: string;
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
  approvedMicroUsd?: number;
  model: TtsModelId;
  text: string;
  voiceId: string;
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

/** Models offered by the shared TTS contract; Kokoro first so it stays the UI default. */
export function listNodeFlowTtsModels(): NodeFlowTtsModel[] {
  return TTS_MODELS.map((model) => ({
    id: model.id,
    label: model.label,
    maxText: model.maxText,
    supportsSpeed: model.supportsSpeed,
  }));
}

/** Curated voices for the selected model; defaults to the legacy Kokoro list. */
export function listNodeFlowTtsVoices(model: TtsModelId = "kokoro"): NodeFlowTtsVoice[] {
  return (listTtsVoices(model) as TtsVoiceList).map((voice) => ({
    id: voice.id,
    label: voice.label,
  }));
}

export function defaultNodeFlowTtsVoiceId(model: TtsModelId = "kokoro"): string {
  return defaultTtsVoiceId(model);
}

export function nodeFlowTtsTextLimit(model: TtsModelId = "kokoro"): number {
  return getTtsModelConfig(model).maxText;
}

export function nodeFlowTtsSupportsSpeed(model: TtsModelId = "kokoro"): boolean {
  return getTtsModelConfig(model).supportsSpeed;
}

/** Only balance-backed requests need a cost estimate. */
export function quoteNodeFlowTtsMicroUsd(model: TtsModelId, textLength: number): number | null {
  if (!isBillingEnabled() || !Number.isFinite(textLength) || textLength <= 0) return null;
  try {
    return quoteTtsMicroUsd({ modelId: model, textLength }).microUsd;
  } catch {
    return null;
  }
}

/** Canonical identity of a generation attempt; any payload change means a different request. */
export function nodeFlowTtsAttemptSignature(
  input: NodeFlowVoiceoverInput | AudioClipInput,
): string {
  if ("durationSeconds" in input)
    return JSON.stringify([
      input.model,
      input.text,
      input.durationSeconds,
      input.model === "music" && input.instrumental,
    ]);
  return JSON.stringify([input.model, input.text, input.voiceId, input.speed]);
}

/**
 * Keep the pending idempotency key when the user retries an unchanged payload (e.g. after a
 * network failure) and mint a fresh one when the payload changed. Callers clear their pending
 * attempt after a successful response or when the attempt is abandoned (panel closed, node gone).
 */
export function nextNodeFlowTtsAttempt(
  pending: NodeFlowTtsAttempt | null,
  input: NodeFlowVoiceoverInput | AudioClipInput,
  createKey: () => string = () => crypto.randomUUID(),
): NodeFlowTtsAttempt {
  const signature = nodeFlowTtsAttemptSignature(input);
  if (pending?.signature === signature) return pending;
  return { signature, requestKey: createKey() };
}

/**
 * Generate a voiceover through the API (server stores it as an audio asset) and return it.
 *
 * Uses the quiet client on purpose: callers classify 402/429 failures themselves
 * (`describeNodeFlowTtsFailure`) so the user sees one localized message instead of the raw server
 * text plus a second generic toast.
 */
export async function generateNodeFlowVoiceover(
  input: NodeFlowVoiceoverInput | AudioClipInput,
  requestKey: string,
  ownerId: string,
  signal?: AbortSignal,
): Promise<NodeFlowVoiceoverAsset> {
  for (let poll = 0; poll < 150; poll++) {
    signal?.throwIfAborted();
    const result = await unwrap(
      quietApi.api.tts.generate.$post(
        { json: { ...input, requestKey } },
        accountRequest(ownerId, signal),
      ),
    );
    if (!("pending" in result)) return result;
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
  throw new AudioClipPending();
}

export class AudioClipPending extends Error {}

const savedClipSchema = z.strictObject({
  ownerId: z.string().min(1),
  projectId: z.string().min(1),
  nodeId: z.string().min(1),
  createdAt: z.number().int().positive(),
  mediaUrl: z.string().nullable(),
  request: audioClipSchema.refine((input) => z.uuid().safeParse(input.requestKey).success),
});
export type SavedAudioClip = z.infer<typeof savedClipSchema>;

export function audioClipStorage(ownerId: string, projectId: string) {
  const prefix = `node-flow-audio:v1:${encodeURIComponent(ownerId)}:${encodeURIComponent(projectId)}:`;
  const key = (id: string) => prefix + encodeURIComponent(id);
  function read(name: string) {
    try {
      const raw = window.localStorage.getItem(name);
      if (!raw) return null;
      const entry = savedClipSchema.parse(JSON.parse(raw));
      return entry.ownerId === ownerId &&
        entry.projectId === projectId &&
        key(entry.nodeId) === name
        ? entry
        : null;
    } catch {
      return null;
    }
  }
  return {
    async exclusive<T>(id: string, action: () => Promise<T>): Promise<T> {
      return window.navigator.locks?.request
        ? window.navigator.locks.request(key(id), action)
        : action();
    },
    list() {
      const entries: SavedAudioClip[] = [];
      try {
        const store = window.localStorage;
        for (let i = 0; i < store.length; i++) {
          const name = store.key(i);
          if (!name?.startsWith(prefix)) continue;
          const entry = read(name);
          if (entry) entries.push(entry);
        }
      } catch {
        return [];
      }
      return entries;
    },
    get(nodeId: string) {
      return read(key(nodeId));
    },
    save(entry: SavedAudioClip) {
      try {
        const name = key(entry.nodeId);
        window.localStorage.setItem(name, JSON.stringify(savedClipSchema.parse(entry)));
        return read(name)?.request.requestKey === entry.request.requestKey;
      } catch {
        return false;
      }
    },
    remove(entry: SavedAudioClip) {
      const name = key(entry.nodeId);
      if (read(name)?.request.requestKey === entry.request.requestKey) {
        try {
          window.localStorage.removeItem(name);
        } catch {
          return;
        }
      }
    },
  };
}
