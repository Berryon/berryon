import { isDesktopCloud, keyRequiredCode } from "../lib/desktop-cloud-session";
/**
 * POST /api/tts/generate checks durable replay, budget and estimated storage before fal
 * Kokoro. It stores audio under the caller's R2 prefix, then locks the owner to recheck
 * actual quota and atomically record the asset and usage. Tests mock fal and fetch.
 */

import { randomUUID } from "node:crypto";
import type { KokoroBritishEnglishInput } from "@fal-ai/client/endpoints";
import { zValidator } from "@hono/zod-validator";
import {
  audioGenerateSchema,
  ERROR_CODES,
  getTtsModelConfig,
  mediaKeyRequiredMessage,
  quoteAudioClipMicroUsd,
  quoteTtsMicroUsd,
  type TtsGenerateInput,
  type TtsGenerateResult,
  type TtsVoiceId,
} from "@repo/shared";
import { Hono } from "hono";
import { getDb } from "../db";
import {
  decodeClipReceipt,
  encodeClipReceipt,
  pollClip,
  submitClip,
} from "../lib/audio-clip-provider";
import { getByokOverridesForUser } from "../lib/byok-store";
import {
  assertGenerationPromptAllowed,
  assertGenerationPromptModerated,
} from "../lib/generation-task-service-helpers";
import {
  getActiveApimartCredentials,
  getActiveFalApiKey,
  getFalClient,
  runWithUserMediaByok,
} from "../lib/media-byok-context";
import { mediaCdnUrl } from "../lib/media-url";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { isSelfHostMode } from "../lib/self-host-mode";
import {
  admitTtsRequest,
  completeTtsRequest,
  computeTtsPayloadHash,
  estimateTtsStorageBytes,
  failTtsRequest,
  reconcileTtsUpload,
  recordTtsProviderResult,
} from "../lib/tts-requests";
import "../services/types";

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

/**
 * Kokoro exposes one endpoint per accent and each endpoint types its own voice union, so the
 * advertised voice id decides which endpoint accepts it. British ids are only valid on the British
 * endpoint; every other advertised id uses the American endpoint.
 */
export function ttsFalEndpoint(voiceId: TtsVoiceId): string {
  return isBritishTtsVoice(voiceId) ? TTS_FAL_BRITISH_ENDPOINT : TTS_FAL_ENDPOINT;
}

/** Endpoint for the selected model. Kokoro still splits its voices across two accent endpoints. */
export function resolveTtsFalEndpoint(input: Pick<TtsGenerateInput, "model" | "voiceId">): string {
  if (input.model === "elevenlabs-v4") return TTS_FAL_ELEVENLABS_ENDPOINT;
  if (input.model === "minimax-speech-2.8") return TTS_FAL_MINIMAX_ENDPOINT;
  return ttsFalEndpoint(input.voiceId as TtsVoiceId);
}

/**
 * Map the shared TTS input onto the selected fal endpoint's input shape.
 *
 * This helper is the single translation point for all models. Kokoro's typed schema names the
 * script `prompt`; ElevenLabs v4 uses `text` with stability/similarity defaults; MiniMax Speech 2.8
 * HD wraps the script in `prompt` and the delivery settings in `voice_setting`.
 */
export function buildTtsFalInput(input: TtsGenerateInput): Record<string, unknown> {
  switch (input.model) {
    case "elevenlabs-v4":
      return {
        apply_text_normalization: "auto",
        output_format: "mp3_44100_128",
        similarity_boost: 0.75,
        stability: 0.5,
        text: input.text,
        voice: input.voiceId,
      };
    case "minimax-speech-2.8":
      return {
        language_boost: "English",
        output_format: "url",
        prompt: input.text,
        voice_setting: {
          english_normalization: true,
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

/**
 * Read the duration of a RIFF/WAVE buffer in seconds.
 *
 * Walks the chunk table (fmt to learn byteRate, data to learn byte count). Returns null for
 * non-WAV input or truncated/malformed headers instead of guessing, so an unreadable file still
 * becomes an asset with a null duration rather than a wrong one.
 */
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
      // fmt chunk: format(2) channels(2) sampleRate(4) byteRate(4) ...
      if (chunkSize < 12 || dataStart + 12 > buffer.length) return null;
      byteRate = buffer.readUInt32LE(dataStart + 8);
    } else if (chunkId === "data") {
      if (byteRate <= 0) return null;
      const available = buffer.length - dataStart;
      const dataSize = chunkSize > 0 && chunkSize <= available ? chunkSize : available;
      if (dataSize <= 0) return null;
      return dataSize / byteRate;
    }
    // Chunks are padded to an even byte boundary.
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return null;
}

type DownloadedAudio = { buffer: Buffer; contentType: string };

/**
 * Why a download failed. "not-found" means the stored provider URL expired (HTTP 404/410): the URL
 * must be discarded so a later attempt may synthesize again. "unavailable" is transient (network /
 * 5xx) and the URL stays reusable. "invalid" means the provider returned unusable content.
 */
type TtsDownloadFailure = "not-found" | "unavailable" | "invalid";

type TtsDownloadResult =
  | { ok: true; audio: DownloadedAudio }
  | { ok: false; reason: TtsDownloadFailure };

type UntypedTtsFalResult = {
  data?: { audio?: { url?: string } | null } | null;
  requestId?: string;
};

/**
 * fal's generated endpoint typings do not include the newest TTS endpoints yet, so only the two
 * untyped models go through this narrow cast. The input was built by `buildTtsFalInput`, so the
 * shape is still validated by our own contract.
 */
type SubscribeUntyped = (
  endpointId: string,
  options: { input: Record<string, unknown>; logs: boolean },
) => Promise<UntypedTtsFalResult>;

/**
 * Call the fal endpoint for the selected model and return the provider audio URL.
 *
 * Kokoro needs endpoint-specific narrowing (British voices are not in the generated type union);
 * the newer endpoints are subscribed through the narrow untyped helper above.
 */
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
    // @fal-ai/client aliases every non-American Kokoro input to KokoroHindiInput, so its generated
    // voice union lists Hindi ids (hf_/hm_) and rejects the British bf_/bm_ ids the provider accepts.
    // Keep the narrow cast inside this branch; the American endpoint below stays fully typed.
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

/** Stored asset extension derived from the provider's content type (never guessed from the model). */
export function ttsAudioExtension(contentType: string): string {
  const value = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (value.includes("wav") || value.includes("wave")) return "wav";
  if (value.includes("mpeg") || value.includes("mp3")) return "mp3";
  if (value.includes("ogg")) return "ogg";
  if (value.includes("mp4") || value.includes("m4a")) return "m4a";
  return "bin";
}

/** Human-facing asset title: Kokoro keeps its historical `tts-<voice>.wav` shape. */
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

export const ttsRoute = new Hono().post(
  "/generate",
  zValidator("json", audioGenerateSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    if (isDesktopCloud())
      return err(
        c,
        503,
        "This feature is unavailable on Berryon Cloud",
        "CLOUD_FEATURE_UNAVAILABLE",
      );
    const userByok = await getByokOverridesForUser(session.user.id);
    const input = c.req.valid("json");
    const { approvedMicroUsd } = input;
    const clip = "durationSeconds" in input ? input : null;
    const provider = input.model === "music" ? "apimart" : "fal";
    const blocked = userByok?.blockedProviders?.[provider];
    if (blocked) return err(c, 503, blocked, "MODEL_PROVIDER_UNAVAILABLE");
    const configured =
      provider === "apimart"
        ? userByok?.apimartApiKey?.trim() || getActiveApimartCredentials().apiKey
        : userByok?.falApiKey?.trim() || getActiveFalApiKey();
    if (!configured) {
      if (!isSelfHostMode()) return errors.badRequest(c, "Audio provider is not configured");
      return err(
        c,
        422,
        mediaKeyRequiredMessage(provider),
        keyRequiredCode(ERROR_CODES.MEDIA_KEY_REQUIRED),
        undefined,
        { provider },
      );
    }

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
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
    const userId = session.user.id;
    const requestKey = input.requestKey ?? randomUUID();

    // Paid provider calls are only reachable through a successful admission: durable request-key
    // replay, persistent per-user budget and estimated storage headroom, all under the owner lock.
    let admission: Awaited<ReturnType<typeof admitTtsRequest>>;
    try {
      admission = await getDb().transaction((tx) =>
        admitTtsRequest(tx, {
          approvedMicroUsd,
          userId,
          requestKey,
          chargeMicroUsd,
          payloadHash,
          clip: Boolean(clip),
          estimatedBytes: clip
            ? clip.durationSeconds * 24000
            : estimateTtsStorageBytes(input.text.length),
        }),
      );
    } catch (error) {
      console.error("[TTS] Admission failed:", errorMessage(error));
      return errors.internal(c, "Failed to admit voiceover request");
    }

    switch (admission.kind) {
      case "replay":
        return ok(c, admission.result);
      case "quote-changed":
        return err(c, 409, "Voiceover price changed", "QUOTE_CHANGED", undefined, {
          microUsd: chargeMicroUsd,
        });
      case "payload-mismatch":
        return err(
          c,
          409,
          "This voiceover request key was already used with different parameters. Start a new request.",
          "TTS_REQUEST_KEY_MISMATCH",
        );
      case "unauthorized":
        return errors.unauthorized(c);
      case "in-progress":
        if (clip) return ok(c, { pending: true as const }, 202);
        return err(
          c,
          409,
          "This voiceover is still being generated. Please wait a moment and try again.",
          "TTS_IN_PROGRESS",
        );
      case "asset-missing":
        return err(
          c,
          409,
          "The generated voiceover file was deleted. Generate a new voiceover.",
          "TTS_ASSET_MISSING",
        );
      case "submit-unknown":
        return err(c, 502, "Could not confirm the audio submission", "AUDIO_SUBMIT_UNKNOWN");
      case "attempts-exhausted":
        return err(
          c,
          429,
          "This voiceover request reached its retry limit. Start a new request.",
          "TTS_ATTEMPTS_EXHAUSTED",
        );
      case "rate-limited":
        c.header("Retry-After", String(admission.retryAfterSeconds));
        return err(c, 429, admission.message, "RATE_LIMITED", undefined, {
          retryAfterSeconds: admission.retryAfterSeconds,
          window: admission.window,
        });
      case "insufficient-balance":
        return err(
          c,
          402,
          "Insufficient balance to generate voiceover",
          ERROR_CODES.INSUFFICIENT_BALANCE,
          undefined,
          {
            requiredMicroUsd: admission.requiredMicroUsd,
            balanceMicroUsd: admission.balanceMicroUsd,
          },
        );
      case "insufficient-storage":
        return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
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

    // A retry of an already-synthesized request resumes from the persisted provider result instead
    // of paying the provider a second time (R2).
    let measuredDuration: number | null = null;
    let audioUrl: string | null = admission.providerAudioUrl;
    if ("durationSeconds" in input) {
      if (!audioUrl) {
        try {
          const prompt = { prompt: input.text };
          assertGenerationPromptAllowed(prompt);
          await assertGenerationPromptModerated(prompt);
        } catch {
          await recordFailure(ERROR_CODES.GENERATION_CONTENT_BLOCKED);
          return err(c, 403, "Not allowed", ERROR_CODES.GENERATION_CONTENT_BLOCKED);
        }
      }
      try {
        const stored = audioUrl ? decodeClipReceipt(audioUrl) : null;
        const result =
          stored && "url" in stored
            ? stored
            : await runWithUserMediaByok(userByok, async () =>
                stored ? pollClip(input, stored.taskId) : submitClip(input),
              );
        if (result === "failed") {
          await recordFailure("AUDIO_TASK_FAILED", { clearProviderAudioUrl: true });
          return err(c, 502, "Audio generation failed", "AUDIO_TASK_FAILED");
        }
        const receipt = result === "waiting" ? stored : result;
        if (!receipt) throw new Error("Missing audio task");
        const waiting = "taskId" in receipt;
        const persisted = await recordTtsProviderResult({
          userId,
          requestId,
          attemptCount,
          providerAudioUrl: encodeClipReceipt(receipt),
          waiting,
        });
        if (!persisted) return errors.conflict(c, "Audio request superseded");
        if (waiting) return ok(c, { pending: true as const }, 202);
        audioUrl = receipt.url;
        measuredDuration = receipt.durationSeconds;
      } catch {
        await recordFailure(audioUrl ? "AUDIO_POLL_FAILED" : "AUDIO_SUBMIT_UNKNOWN");
        return err(
          c,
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
        return err(c, 502, "TTS generation failed", "TTS_GENERATION_FAILED");
      }
      // Persist the result before touching storage: if download / R2 / save fails afterwards, the
      // retry can reuse this URL without another synthesis.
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
        return err(c, 502, "Audio download failed", "AUDIO_DOWNLOAD_FAILED");
      }
      if (download.reason === "not-found") {
        // The stored provider URL expired: drop it so the next attempt may synthesize again.
        await recordFailure("TTS_PROVIDER_RESULT_EXPIRED", { clearProviderAudioUrl: true });
        return err(
          c,
          502,
          "The generated voiceover expired. Retry to generate it again.",
          "TTS_PROVIDER_RESULT_EXPIRED",
        );
      }
      if (download.reason === "invalid") {
        // Unusable provider payload: allow the next attempt to synthesize a fresh result.
        await recordFailure("TTS_GENERATION_FAILED", { clearProviderAudioUrl: true });
        return err(c, 502, "TTS generation failed", "TTS_GENERATION_FAILED");
      }
      // Transient download failure: keep the provider URL so the retry only re-downloads.
      await recordFailure("TTS_GENERATION_FAILED");
      return err(c, 502, "TTS generation failed", "TTS_GENERATION_FAILED");
    }
    const audio = download.audio;

    const extension = ttsAudioExtension(audio.contentType);
    const key = `assets/${userId}/tts-${Date.now()}-${randomUUID().slice(0, 8)}.${extension}`;
    const r2Url = mediaCdnUrl(key);
    const superseded = () =>
      errors.conflict(
        c,
        "This voiceover request was retried in another request. Retry to load its result.",
      );
    const cleanupUncommittedUpload = async (errorCode: string) => {
      const current = await reconcileTtsUpload(userId, requestId, key).catch(() => null);
      if (!current) {
        console.warn("[TTS] Cannot verify request status, retaining uploaded audio", {
          requestId,
          key,
        });
        return null;
      }
      if (current.status === "succeeded" && current.result) return ok(c, current.result);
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
      return err(c, 502, "TTS audio upload failed", "TTS_UPLOAD_FAILED");
    }

    const title =
      "durationSeconds" in input
        ? `${input.model}-${requestId.slice(0, 8)}.${extension}`
        : ttsAssetTitle(input, audio.contentType);
    // MP3 (ElevenLabs/MiniMax) is not a RIFF/WAVE file: duration stays null instead of guessing.
    const durationSeconds =
      extension === "wav" ? readWavDurationSeconds(audio.buffer) : measuredDuration;
    let completion: Awaited<ReturnType<typeof completeTtsRequest>>;
    try {
      completion = await getDb().transaction((tx) =>
        completeTtsRequest(tx, {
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
        }),
      );
    } catch (error) {
      console.error("[TTS] Failed to save voiceover asset:", {
        requestId,
        error: errorMessage(error),
      });
      const response = await cleanupUncommittedUpload("TTS_SAVE_FAILED");
      if (response) return response;
      return errors.internal(c, "Failed to save voiceover asset");
    }

    if (completion.kind === "insufficient-storage") {
      console.error("[TTS] Storage quota re-check rejected the generated voiceover:", {
        requestId,
        currentBytes: completion.currentBytes,
        limitBytes: completion.limitBytes,
      });
      await r2Service.delete(key).catch(() => undefined);
      await recordFailure("INSUFFICIENT_STORAGE");
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }
    if (completion.kind === "superseded") {
      // A retry of the same requestKey owns the row now; drop this attempt's object and let the
      // caller replay the winning attempt's stored asset.
      await r2Service.delete(key).catch(() => undefined);
      return superseded();
    }

    const response: TtsGenerateResult = completion.result;
    return ok(c, response);
  },
);

export default ttsRoute;
