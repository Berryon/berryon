import { randomUUID } from "node:crypto";
import type { KokoroBritishEnglishInput } from "@fal-ai/client/endpoints";
import {
  type AudioClipRequest,
  ERROR_CODES,
  getTtsModelConfig,
  mediaKeyRequiredMessage,
  quoteAudioClipMicroUsd,
  quoteTtsMicroUsd,
  type TtsGenerateInput,
  type TtsGenerateResult,
  type TtsVoiceId,
} from "@repo/shared";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { getDb } from "../db";
import type { IR2Service } from "../services/types";
import {
  decodeClipReceipt,
  encodeClipReceipt,
  pollClip,
  pollFalAudio,
  submitClip,
  submitFalVoice,
} from "./audio-clip-provider";
import { getByokOverridesForUser } from "./byok-store";
import { isDesktopCloud, keyRequiredCode } from "./desktop-cloud-session";
import {
  assertGenerationPromptAllowed,
  assertGenerationPromptModerated,
} from "./generation-task-service-helpers";
import {
  getActiveApimartCredentials,
  getActiveFalApiKey,
  getFalClient,
  runWithUserMediaByok,
} from "./media-byok-context";
import { mediaCdnUrl } from "./media-url";
import { readMp3DurationSeconds } from "./mp3-duration";
import { isSelfHostMode } from "./self-host-mode";
import {
  admitTtsRequest,
  completeTtsRequest,
  computeTtsPayloadHash,
  estimateTtsStorageBytes,
  failTtsRequest,
  reconcileTtsUpload,
  recordTtsProviderResult,
  type TtsDbTransaction,
} from "./tts-requests";

export const TTS_FAL_ENDPOINT = "fal-ai/kokoro/american-english";
export const TTS_FAL_BRITISH_ENDPOINT = "fal-ai/kokoro/british-english";
export const TTS_FAL_ELEVENLABS_ENDPOINT = "elevenlabs/tts/eleven-v4";
export const TTS_FAL_MINIMAX_ENDPOINT = "fal-ai/minimax/speech-2.8-hd";

type BritishTtsVoiceId = Extract<TtsVoiceId, "bf_emma" | "bm_george">;

const TTS_DOWNLOAD_TIMEOUT_MS = 30_000;
const TTS_MAX_AUDIO_BYTES = 10 * 1024 * 1024;

function isBritishTtsVoice(voiceId: TtsVoiceId): voiceId is BritishTtsVoiceId {
  return voiceId === "bf_emma" || voiceId === "bm_george";
}

export function ttsFalEndpoint(voiceId: TtsVoiceId): string {
  return isBritishTtsVoice(voiceId) ? TTS_FAL_BRITISH_ENDPOINT : TTS_FAL_ENDPOINT;
}

export function resolveTtsFalEndpoint(input: Pick<TtsGenerateInput, "model" | "voiceId">): string {
  if (input.model === "elevenlabs-v4") return TTS_FAL_ELEVENLABS_ENDPOINT;
  if (input.model === "minimax-speech-2.8") return TTS_FAL_MINIMAX_ENDPOINT;
  return ttsFalEndpoint(input.voiceId as TtsVoiceId);
}

export function buildTtsFalInput(input: TtsGenerateInput): Record<string, unknown> {
  const chinese =
    /\p{Script=Han}/u.test(input.text) &&
    !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(input.text);
  const english = /[a-z]/i.test(input.text) && !/[^a-z\p{P}\p{N}\p{S}\s]/iu.test(input.text);
  switch (input.model) {
    case "elevenlabs-v4":
      return {
        apply_text_normalization: "auto",
        ...(chinese && { language_code: "zh" }),
        output_format: "mp3_44100_128",
        similarity_boost: 0.75,
        stability: 0.5,
        text: input.text,
        voice: input.voiceId,
      };
    case "minimax-speech-2.8":
      return {
        language_boost: chinese ? "Chinese" : "auto",
        output_format: "url",
        prompt: input.text,
        voice_setting: {
          ...(english && { english_normalization: true }),
          pitch: 0,
          speed: input.speed,
          voice_id: input.voiceId,
          vol: 1,
        },
      };
    default:
      return { prompt: input.text, voice: input.voiceId, speed: input.speed };
  }
}

export function readWavDurationSeconds(buffer: Buffer): number | null {
  if (buffer.length < 12) return null;
  if (buffer.toString("ascii", 0, 4) !== "RIFF") return null;
  if (buffer.toString("ascii", 8, 12) !== "WAVE") return null;

  let byteRate = 0;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    if (chunkId === "fmt ") {
      if (chunkSize < 12 || dataStart + 12 > buffer.length) return null;
      byteRate = buffer.readUInt32LE(dataStart + 8);
    } else if (chunkId === "data") {
      if (byteRate <= 0) return null;
      const available = buffer.length - dataStart;
      const dataSize = chunkSize > 0 && chunkSize <= available ? chunkSize : available;
      if (dataSize <= 0) return null;
      return dataSize / byteRate;
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return null;
}

type DownloadedAudio = { buffer: Buffer; contentType: string };

type TtsDownloadFailure = "not-found" | "unavailable" | "invalid";

type TtsDownloadResult =
  | { ok: true; audio: DownloadedAudio }
  | { ok: false; reason: TtsDownloadFailure };

type UntypedTtsFalResult = {
  data?: { audio?: { url?: string } | null } | null;
  requestId?: string;
};

type SubscribeUntyped = (
  endpointId: string,
  options: { input: Record<string, unknown>; logs: boolean },
) => Promise<UntypedTtsFalResult>;

async function subscribeTtsAudio(input: TtsGenerateInput): Promise<string | null> {
  const fal = getFalClient();
  if (input.model !== "kokoro") {
    const subscribeUntyped = fal.subscribe as unknown as SubscribeUntyped;
    const result = await subscribeUntyped(resolveTtsFalEndpoint(input), {
      input: buildTtsFalInput(input),
      logs: false,
    });
    return result.data?.audio?.url ?? null;
  }
  const { prompt, voice, speed } = buildTtsFalInput(input) as {
    prompt: string;
    voice: TtsVoiceId;
    speed: number;
  };
  if (isBritishTtsVoice(voice)) {
    const britishInput = { prompt, voice, speed } as unknown as KokoroBritishEnglishInput;
    const result = await fal.subscribe(TTS_FAL_BRITISH_ENDPOINT, {
      input: britishInput,
      logs: false,
    });
    return result.data.audio?.url ?? null;
  }
  const result = await fal.subscribe(TTS_FAL_ENDPOINT, {
    input: { prompt, voice, speed },
    logs: false,
  });
  return result.data.audio?.url ?? null;
}

export function ttsAudioExtension(contentType: string): string {
  const value = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (value.includes("wav") || value.includes("wave")) return "wav";
  if (value.includes("mpeg") || value.includes("mp3")) return "mp3";
  if (value.includes("ogg")) return "ogg";
  if (value.includes("mp4") || value.includes("m4a")) return "m4a";
  return "bin";
}

function ttsAssetTitle(
  input: Pick<TtsGenerateInput, "model" | "voiceId">,
  contentType: string,
): string {
  const extension = ttsAudioExtension(contentType);
  return input.model === "kokoro"
    ? `tts-${input.voiceId}.${extension}`
    : `tts-${input.model}-${input.voiceId}.${extension}`;
}

async function downloadTtsAudio(url: string, clip: boolean): Promise<TtsDownloadResult> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TTS_DOWNLOAD_TIMEOUT_MS),
      ...(clip && { redirect: "error" as const }),
    });
    if (response.status === 404 || response.status === 410) {
      return { ok: false, reason: "not-found" };
    }
    if (!response.ok) return { ok: false, reason: "unavailable" };
    const contentType =
      response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!contentType.startsWith("audio/")) return { ok: false, reason: "invalid" };
    if (!response.body) return { ok: false, reason: "invalid" };
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > TTS_MAX_AUDIO_BYTES) {
        await reader.cancel();
        return { ok: false, reason: "invalid" };
      }
      chunks.push(value);
    }
    const buffer = Buffer.concat(chunks, length);
    if (buffer.length === 0 || buffer.length > TTS_MAX_AUDIO_BYTES) {
      return { ok: false, reason: "invalid" };
    }
    return { ok: true, audio: { buffer, contentType } };
  } catch (error) {
    console.error(
      "[TTS] Audio download failed:",
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, reason: "unavailable" };
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type AudioResult =
  | { kind: "completed"; result: TtsGenerateResult }
  | { kind: "pending" }
  | {
      kind: "error";
      status: ContentfulStatusCode;
      message: string;
      code: string;
      details?: Record<string, unknown>;
    };

function failure(
  status: ContentfulStatusCode,
  message: string,
  code: string,
  details?: Record<string, unknown>,
): AudioResult {
  return { kind: "error", status, message, code, details };
}

export interface AudioRunHooks {
  requestId: string;
  admitted(tx: TtsDbTransaction): Promise<void>;
  completed(tx: TtsDbTransaction, result: TtsGenerateResult): Promise<void>;
}

export async function generateAudio(
  userId: string,
  input: TtsGenerateInput | AudioClipRequest,
  r2Service: IR2Service,
  flow?: AudioRunHooks,
): Promise<AudioResult> {
  if (isDesktopCloud())
    return failure(
      503,
      "This feature is unavailable on Berryon Cloud",
      "CLOUD_FEATURE_UNAVAILABLE",
    );
  const userByok = await getByokOverridesForUser(userId);

  const { approvedMicroUsd } = input;
  const clip = "durationSeconds" in input ? input : null;
  const provider = input.model === "music" ? "apimart" : "fal";
  const blocked = userByok?.blockedProviders?.[provider];
  if (blocked) return failure(503, blocked, "MODEL_PROVIDER_UNAVAILABLE");
  const configured =
    provider === "apimart"
      ? userByok?.apimartApiKey?.trim() || getActiveApimartCredentials().apiKey
      : userByok?.falApiKey?.trim() || getActiveFalApiKey();
  if (!configured) {
    if (!isSelfHostMode()) return failure(400, "Audio provider is not configured", "BAD_REQUEST");
    return failure(
      422,
      mediaKeyRequiredMessage(provider),
      keyRequiredCode(ERROR_CODES.MEDIA_KEY_REQUIRED),
      { provider },
    );
  }

  if (!r2Service.isConfigured()) {
    return failure(503, "Storage is not configured", "SERVICE_UNAVAILABLE");
  }
  const quote = isSelfHostMode()
    ? null
    : "durationSeconds" in input
      ? quoteAudioClipMicroUsd(input.model, input.durationSeconds)
      : quoteTtsMicroUsd({ modelId: input.model, textLength: input.text.length });
  const chargeMicroUsd = quote?.microUsd ?? 0;
  const payloadHash = computeTtsPayloadHash(
    "durationSeconds" in input
      ? input
      : {
          model: input.model,
          voiceId: input.voiceId,
          speed: getTtsModelConfig(input.model).supportsSpeed ? input.speed : 1,
          text: input.text,
        },
  );

  const requestKey = input.requestKey ?? randomUUID();

  let admission: Awaited<ReturnType<typeof admitTtsRequest>>;
  try {
    admission = await getDb().transaction(async (tx) => {
      const outcome = await admitTtsRequest(tx, {
        flowRequestId: flow?.requestId,
        approvedMicroUsd,
        userId,
        requestKey,
        chargeMicroUsd,
        payloadHash,
        clip: Boolean(clip),
        estimatedBytes: clip
          ? clip.durationSeconds * 24000
          : estimateTtsStorageBytes(input.text.length),
      });
      if (outcome.kind === "admitted") await flow?.admitted(tx);
      return outcome;
    });
  } catch (error) {
    if (flow) throw error;
    console.error("[TTS] Admission failed:", errorMessage(error));
    return failure(500, "Failed to admit voiceover request", "INTERNAL_ERROR");
  }

  switch (admission.kind) {
    case "replay":
      return { kind: "completed", result: admission.result };
    case "quote-changed":
      return failure(409, "Voiceover price changed", "QUOTE_CHANGED", {
        microUsd: chargeMicroUsd,
      });
    case "payload-mismatch":
      return failure(
        409,
        "This voiceover request key was already used with different parameters. Start a new request.",
        "TTS_REQUEST_KEY_MISMATCH",
      );
    case "unauthorized":
      return failure(401, "Unauthorized", "UNAUTHORIZED");
    case "in-progress":
      if (clip) return { kind: "pending" };
      return failure(
        409,
        "This voiceover is still being generated. Please wait a moment and try again.",
        "TTS_IN_PROGRESS",
      );
    case "asset-missing":
      return failure(
        409,
        "The generated voiceover file was deleted. Generate a new voiceover.",
        "TTS_ASSET_MISSING",
      );
    case "submit-unknown":
      return failure(502, "Could not confirm the audio submission", "AUDIO_SUBMIT_UNKNOWN");
    case "attempts-exhausted":
      return failure(
        429,
        "This voiceover request reached its retry limit. Start a new request.",
        "TTS_ATTEMPTS_EXHAUSTED",
      );
    case "rate-limited":
      return failure(429, admission.message, "RATE_LIMITED", {
        retryAfterSeconds: admission.retryAfterSeconds,
        window: admission.window,
      });
    case "insufficient-balance":
      return failure(
        402,
        "Insufficient balance to generate voiceover",
        ERROR_CODES.INSUFFICIENT_BALANCE,
        {
          requiredMicroUsd: admission.requiredMicroUsd,
          balanceMicroUsd: admission.balanceMicroUsd,
        },
      );
    case "insufficient-storage":
      return failure(402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
  }

  const { requestId, attemptCount } = admission;
  const recordFailure = async (
    errorCode: string,
    options?: { clearProviderAudioUrl?: boolean },
  ) => {
    try {
      await failTtsRequest({
        userId,
        requestId,
        attemptCount,
        errorCode,
        ...(options?.clearProviderAudioUrl ? { clearProviderAudioUrl: true } : {}),
      });
    } catch (error) {
      console.error("[TTS] Failed to record request failure:", {
        requestId,
        errorCode,
        error: errorMessage(error),
      });
    }
  };

  let measuredDuration: number | null = null;
  let audioUrl: string | null = admission.providerAudioUrl;
  if ("durationSeconds" in input || (flow && (!audioUrl || audioUrl.startsWith("audio:")))) {
    if (clip && !audioUrl) {
      try {
        const prompt = { prompt: input.text };
        assertGenerationPromptAllowed(prompt);
        await assertGenerationPromptModerated(prompt);
      } catch {
        await recordFailure(ERROR_CODES.GENERATION_CONTENT_BLOCKED);
        return failure(403, "Not allowed", ERROR_CODES.GENERATION_CONTENT_BLOCKED);
      }
    }
    const persist = (providerAudioUrl: string, waiting = false) =>
      recordTtsProviderResult({
        userId,
        requestId,
        attemptCount,
        providerAudioUrl,
        waiting,
      });
    try {
      const stored = audioUrl ? decodeClipReceipt(audioUrl) : null;
      const result = await runWithUserMediaByok(userByok, async () => {
        if (stored && "url" in stored) return stored;
        if ("durationSeconds" in input)
          return stored ? pollClip(input, stored.taskId) : submitClip(input);
        const endpoint = resolveTtsFalEndpoint(input);
        const task = stored ?? (await submitFalVoice(endpoint, buildTtsFalInput(input)));
        if (!stored) {
          audioUrl = encodeClipReceipt(task);
          if (!(await persist(audioUrl))) return "superseded" as const;
        }
        return pollFalAudio(endpoint, task.taskId, null);
      });
      if (result === "superseded") return failure(409, "Audio request superseded", "CONFLICT");
      if (result === "failed") {
        const code = clip ? "AUDIO_TASK_FAILED" : "TTS_GENERATION_FAILED";
        await recordFailure(code, { clearProviderAudioUrl: true });
        return failure(502, "Audio generation failed", code);
      }
      const receipt = result === "waiting" && audioUrl ? decodeClipReceipt(audioUrl) : result;
      if (receipt === "waiting") throw new Error("Missing audio task");
      const waiting = "taskId" in receipt;
      const persisted = await persist(
        waiting || clip ? encodeClipReceipt(receipt) : receipt.url,
        waiting,
      );
      if (!persisted) return failure(409, "Audio request superseded", "CONFLICT");
      if (waiting) return { kind: "pending" };
      audioUrl = receipt.url;
      measuredDuration = receipt.durationSeconds;
    } catch {
      if (flow && audioUrl && "taskId" in decodeClipReceipt(audioUrl)) {
        if (!(await persist(audioUrl, true)))
          return failure(409, "Audio request superseded", "CONFLICT");
        return { kind: "pending" };
      }
      await recordFailure(audioUrl ? "AUDIO_POLL_FAILED" : "AUDIO_SUBMIT_UNKNOWN");
      return failure(
        502,
        "Audio generation unavailable",
        audioUrl ? "AUDIO_POLL_FAILED" : "AUDIO_SUBMIT_UNKNOWN",
      );
    }
  } else if (audioUrl) {
    console.info("[TTS] Reusing persisted provider result:", { requestId });
  } else {
    try {
      audioUrl = await runWithUserMediaByok(userByok, () => subscribeTtsAudio(input));
    } catch (error) {
      console.error("[TTS] fal generation failed:", { requestId, error: errorMessage(error) });
    }
    if (!audioUrl) {
      await recordFailure("TTS_GENERATION_FAILED");
      return failure(502, "TTS generation failed", "TTS_GENERATION_FAILED");
    }
    try {
      const persisted = await recordTtsProviderResult({
        userId,
        requestId,
        attemptCount,
        providerAudioUrl: audioUrl,
      });
      if (!persisted) {
        console.error("[TTS] Provider result was not persisted for a superseded attempt:", {
          requestId,
        });
      }
    } catch (error) {
      console.error("[TTS] Failed to persist provider result:", {
        requestId,
        error: errorMessage(error),
      });
    }
  }

  const download = await downloadTtsAudio(audioUrl, Boolean(clip));
  if (!download.ok) {
    if (clip) {
      await recordFailure("AUDIO_DOWNLOAD_FAILED");
      return failure(502, "Audio download failed", "AUDIO_DOWNLOAD_FAILED");
    }
    if (download.reason === "not-found") {
      await recordFailure("TTS_PROVIDER_RESULT_EXPIRED", { clearProviderAudioUrl: true });
      return failure(
        502,
        "The generated voiceover expired. Retry to generate it again.",
        "TTS_PROVIDER_RESULT_EXPIRED",
      );
    }
    if (download.reason === "invalid") {
      await recordFailure("TTS_GENERATION_FAILED", { clearProviderAudioUrl: true });
      return failure(502, "TTS generation failed", "TTS_GENERATION_FAILED");
    }
    await recordFailure("TTS_GENERATION_FAILED");
    return failure(502, "TTS generation failed", "TTS_GENERATION_FAILED");
  }
  const audio = download.audio;

  const extension = ttsAudioExtension(audio.contentType);
  const key = `assets/${userId}/tts-${Date.now()}-${randomUUID().slice(0, 8)}.${extension}`;
  const r2Url = mediaCdnUrl(key);
  const superseded = () =>
    failure(
      409,
      "This voiceover request was retried in another request. Retry to load its result.",
      "CONFLICT",
    );
  const cleanupUncommittedUpload = async (errorCode: string): Promise<AudioResult | null> => {
    const current = await reconcileTtsUpload(userId, requestId, key).catch(() => null);
    if (!current) {
      console.warn("[TTS] Cannot verify request status, retaining uploaded audio", {
        requestId,
        key,
      });
      return null;
    }
    if (current.status === "succeeded" && current.result)
      return { kind: "completed", result: current.result };
    await r2Service.delete(key).catch(() => undefined);
    if (current.status === "succeeded") return superseded();
    await recordFailure(errorCode);
    return null;
  };
  try {
    await r2Service.upload({
      key,
      data: audio.buffer,
      contentType: audio.contentType,
      cacheControl: "public, max-age=31536000, immutable",
    });
  } catch (error) {
    console.error("[TTS] R2 upload failed:", { requestId, error: errorMessage(error) });
    const response = await cleanupUncommittedUpload("TTS_UPLOAD_FAILED");
    if (response) return response;
    return failure(502, "TTS audio upload failed", "TTS_UPLOAD_FAILED");
  }

  const title =
    "durationSeconds" in input
      ? `${input.model}-${requestId.slice(0, 8)}.${extension}`
      : ttsAssetTitle(input, audio.contentType);

  const durationSeconds =
    extension === "wav"
      ? readWavDurationSeconds(audio.buffer)
      : extension === "mp3"
        ? (readMp3DurationSeconds(audio.buffer) ?? measuredDuration)
        : measuredDuration;
  let completion: Awaited<ReturnType<typeof completeTtsRequest>>;
  try {
    completion = await getDb().transaction(async (tx) => {
      const outcome = await completeTtsRequest(tx, {
        userId,
        requestId,
        attemptCount,
        chargeMicroUsd,
        metadata:
          "durationSeconds" in input
            ? {
                model: input.model,
                durationSeconds: input.durationSeconds,
                supplierMicroUsd: quote?.supplierMicroUsd ?? 0,
              }
            : {
                model: input.model,
                voiceId: input.voiceId,
                charCount: input.text.length,
                supplierMicroUsd: quote?.supplierMicroUsd ?? 0,
              },
        title,
        r2Key: key,
        r2Url,
        mimeType: audio.contentType,
        fileSize: audio.buffer.length,
        durationSeconds,
      });
      if (outcome.kind === "completed")
        await flow?.completed(tx, { ...outcome.result, durationSeconds });
      return outcome;
    });
  } catch (error) {
    console.error("[TTS] Failed to save voiceover asset:", {
      requestId,
      error: errorMessage(error),
    });
    const response = await cleanupUncommittedUpload("TTS_SAVE_FAILED");
    if (response) return response;
    return failure(500, "Failed to save voiceover asset", "INTERNAL_ERROR");
  }

  if (completion.kind === "insufficient-storage") {
    console.error("[TTS] Storage quota re-check rejected the generated voiceover:", {
      requestId,
      currentBytes: completion.currentBytes,
      limitBytes: completion.limitBytes,
    });
    await r2Service.delete(key).catch(() => undefined);
    await recordFailure("INSUFFICIENT_STORAGE");
    return failure(402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
  }
  if (completion.kind === "superseded") {
    await r2Service.delete(key).catch(() => undefined);
    return superseded();
  }

  const response: TtsGenerateResult = completion.result;
  return { kind: "completed", result: response };
}
