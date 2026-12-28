import { setTimeout as sleep } from "node:timers/promises";
import {
  getFalOrdinaryImageEditEndpoint,
  getFalOrdinaryImageEndpoint,
  parseFalQueueStatus,
  readGenerationExecutionSpec,
} from "@repo/generation-core";
import {
  ANGLE_MODEL_ID,
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  type TaggedImageTaskPayload,
  VIDEO_UPSCALE_MODEL,
} from "@repo/shared";
import type { IAIService } from "../services/types";
import type { ProviderRecovery } from "../worker/delivery-checkpoint";
import { ApimartImageGenerationAdapter } from "./apimart-image-adapter";
import {
  ApimartMidjourneyAdapter,
  canApimartMidjourneyExecuteModel,
} from "./apimart-midjourney-adapter";
import { ApimartApiError, ApimartTimeoutError } from "./apimart-provider-http";
import { ApimartVideoGenerationAdapter } from "./apimart-video-adapter";
import { downloadBriaLayers } from "./bria-decompose";
import {
  DecomposeInpaintError,
  decomposeImageViaApimart,
  decomposeImageViaNanoBanana3,
} from "./decompose";
import {
  downloadFalAngle,
  downloadFalBackground,
  downloadFalImages,
  downloadFalUpscale,
  downloadFalVector,
  type FalResult,
} from "./fal-ai";
import { FAL_VIDEO_EDIT_MAP, FAL_VIDEO_T2V_MAP } from "./fal-ai-utils";
import { downloadFalExpansion } from "./fal-expand-image";
import { downloadFalVideoResult } from "./fal-video-subscribe";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";
import type { GenerateImageResult, GenerateMultipleImagesResult } from "./generation-types";
import { getActiveApimartCredentials, getFalClient } from "./media-byok-context";
import { unpackGeneratedArtwork } from "./unpack-generated-artwork";

type RecoveryTask = Pick<
  ClaimedTaskExecutionPayload,
  "type" | "provider" | "providerModel" | "requestPayload"
>;

export function supportsProviderRecovery(task: RecoveryTask): boolean {
  const fal = task.provider === "fal";
  if (!fal && task.provider !== "apimart") return false;
  try {
    if (task.type === "video_generate") return true;
    if (task.type === "video_edit") {
      const edit = extractVideoEditTaskPayload(task.requestPayload).payload;
      if (!("tool" in edit)) return task.providerModel === "happy-horse";
      switch (edit.tool) {
        case "upscale":
          return fal && task.providerModel === VIDEO_UPSCALE_MODEL;
        case "extend":
        case "edit":
          return !fal && task.providerModel === "happywan";
        default:
          edit satisfies never;
          return false;
      }
    }
    const tagged = extractImageTaskPayload(task.requestPayload);
    switch (tagged.operation) {
      case "generate":
      case "upscale":
        return true;
      case "inpaint":
        return !fal;
      case "angle":
      case "bg_remove":
      case "vectorize":
      case "expand":
        return fal;
      case "decompose": {
        const model = tagged.payload.model ?? task.providerModel;
        return fal
          ? model === "bria-ad-delayer"
          : model === "seedream-5-pro" || model === "nano-banana-3";
      }
      default:
        tagged satisfies never;
        return false;
    }
  } catch {
    return false;
  }
}

export function legacyFalEndpoint(task: RecoveryTask) {
  const spec = readGenerationExecutionSpec(task.requestPayload);
  if (spec?.adapterKind.startsWith("fal-")) return spec.endpoint;
  const model = task.providerModel;
  if (task.type === "video_generate") return FAL_VIDEO_T2V_MAP[model];
  if (task.type === "video_edit")
    return model === VIDEO_UPSCALE_MODEL ? model : FAL_VIDEO_EDIT_MAP[model];
  const tagged = extractImageTaskPayload(task.requestPayload);
  switch (tagged.operation) {
    case "generate":
      if (tagged.payload.editableSvg) return "google/nano-banana-3/svg-layering";
      return tagged.payload.referenceImages?.length
        ? getFalOrdinaryImageEditEndpoint(model)
        : getFalOrdinaryImageEndpoint(model);
    case "angle":
      return ANGLE_MODEL_ID;
    case "bg_remove":
      return "fal-ai/bria/background/remove";
    case "decompose":
      return model === "bria-ad-delayer" ? "bria/ad-delayer" : undefined;
    case "upscale":
    case "expand":
    case "vectorize":
      return model;
    case "inpaint":
      return undefined;
    default:
      return tagged satisfies never;
  }
}

function apimart() {
  const { apiKey, baseUrl } = getActiveApimartCredentials();
  if (!apiKey) throw new Error("Missing APIMart key");
  return { apiKey, baseUrl };
}

export async function withProviderSignal<T>(
  signal: AbortSignal | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  if (!signal) return fn();
  signal.throwIfAborted();
  let stop!: () => void;
  const aborted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([fn(), aborted]);
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

class FalTaskFailedError extends Error {}

export function isDefinitiveProviderFailure(error: unknown, requestId: string): boolean {
  if (error instanceof DecomposeInpaintError)
    return isDefinitiveProviderFailure(error.cause, requestId);
  if (error instanceof FalTaskFailedError) return true;
  if (
    error instanceof ApimartApiError &&
    (error.taskError !== undefined ||
      error.message === `APIMart task ${requestId} failed` ||
      error.message === `APIMart task ${requestId} was cancelled` ||
      error.message === `APIMart task ${requestId} cancelled`)
  )
    return true;
  if (!error || typeof error !== "object") return false;
  const { status, code } = error as { status?: number; code?: number };
  if (status === 429 || (status && status >= 500)) return false;
  return (
    status === 404 ||
    status === 410 ||
    code === 404 ||
    code === 410 ||
    (status === 422 && !(error instanceof ApimartApiError))
  );
}

export class ProviderResultReader {
  readonly deadlineMs: number;
  readonly signal: AbortSignal;
  constructor(
    private readonly saved: ProviderRecovery,
    shutdown?: AbortSignal,
  ) {
    this.deadlineMs = Math.min(saved.deadline.getTime(), Date.now() + 30 * 60_000);
    const remaining = this.deadlineMs - Date.now();
    const timeout =
      remaining <= 0
        ? AbortSignal.abort(new ApimartTimeoutError("Provider recovery deadline expired"))
        : AbortSignal.timeout(remaining);
    this.signal = shutdown ? AbortSignal.any([shutdown, timeout]) : timeout;
  }

  private async falResult(): Promise<FalResult> {
    const { falEndpoint, requestId } = this.saved;
    if (!falEndpoint || !/^[\w-]+$/.test(requestId))
      throw new FalTaskFailedError("Invalid fal recovery receipt");
    const { queue } = getFalClient();
    const options = { requestId, abortSignal: this.signal };
    for (;;) {
      this.signal.throwIfAborted();
      const status = await queue.status(falEndpoint, options);
      if (["FAILED", "CANCELLED"].includes(status.status) || ("error" in status && status.error)) {
        throw new FalTaskFailedError("fal request failed");
      }
      if (parseFalQueueStatus(status) === "completed") {
        const { data } = await queue.result(falEndpoint, options);
        return { data, requestId };
      }
      await sleep(2000, undefined, { signal: this.signal });
    }
  }

  async video(modelId: string, operation: "generation" | "edit") {
    const start = Date.now();
    const { requestId, falEndpoint } = this.saved;
    if (!falEndpoint)
      return new ApimartVideoGenerationAdapter(apimart()).downloadCompletedVideo(
        requestId,
        start,
        this.deadlineMs,
      );
    const { data } = await this.falResult();
    return downloadFalVideoResult(
      data as Parameters<typeof downloadFalVideoResult>[0],
      modelId,
      start,
      operation,
      requestId,
    );
  }

  async layers(
    params: Parameters<IAIService["decomposeImage"]>[0],
  ): ReturnType<IAIService["decomposeImage"]> {
    if (this.saved.falEndpoint) {
      if (params.model !== "bria-ad-delayer")
        throw new FalTaskFailedError("Unsupported layer recovery");
      const start = Date.now();
      return downloadBriaLayers(await this.falResult(), params.textMode ?? "svg", start);
    }
    const read =
      params.model === "seedream-5-pro" ? decomposeImageViaApimart : decomposeImageViaNanoBanana3;
    return read(params, { requestId: this.saved.requestId, deadlineMs: this.deadlineMs });
  }

  async images(
    tagged: Exclude<TaggedImageTaskPayload, { operation: "decompose" }>,
  ): Promise<GenerateMultipleImagesResult> {
    const start = Date.now();
    const { requestId, falEndpoint } = this.saved;
    if (!falEndpoint) {
      const adapter = new ApimartImageGenerationAdapter(apimart());
      if (tagged.operation === "generate") {
        const { model, editableSvg } = tagged.payload;
        if (model && canApimartMidjourneyExecuteModel(model))
          return new ApimartMidjourneyAdapter(apimart()).downloadImages(
            requestId,
            start,
            this.deadlineMs,
          );
        if (editableSvg && model === "nano-banana-3") {
          const { svgText } = await adapter.downloadSvg(requestId, start, this.deadlineMs);
          const { layers } = await unpackGeneratedArtwork(svgText);
          const totalDurationMs = Date.now() - start;
          return {
            images: layers.map((layer) => ({ ...layer, durationMs: totalDurationMs })),
            totalDurationMs,
            providerRequestId: requestId,
          };
        }
      }
      const result = await adapter.downloadImages(requestId, start, this.deadlineMs);
      if (tagged.operation !== "generate") result.images = result.images.slice(0, 1);
      return result;
    }
    const result = await this.falResult();
    if (tagged.operation === "generate") {
      const { model, editableSvg } = tagged.payload;
      return downloadFalImages(result, model ?? "nano-banana-2", undefined, editableSvg, start);
    }
    let image: GenerateImageResult;
    switch (tagged.operation) {
      case "angle":
        image = await downloadFalAngle(result, tagged.payload.outputSize, start);
        break;
      case "bg_remove":
        image = await downloadFalBackground(result, start);
        break;
      case "vectorize":
        image = await downloadFalVector(result, start);
        break;
      case "expand":
        image = await downloadFalExpansion(
          result.data,
          falEndpoint,
          tagged.payload.targetWidth,
          tagged.payload.targetHeight,
          start,
        );
        break;
      case "upscale": {
        const upscaled = await downloadFalUpscale(result, start);
        const { default: sharp } = await import("sharp");
        const { width, height } = await sharp(upscaled.imageData).metadata();
        if (!width || !height) throw new Error("Upscale output dimensions could not be determined");
        image = { ...upscaled, width, height };
        break;
      }
      case "inpaint":
        throw new FalTaskFailedError("Unsupported fal operation");
      default:
        return tagged satisfies never;
    }
    return { images: [image], totalDurationMs: image.durationMs, providerRequestId: requestId };
  }
}
export function recoveryError(error: unknown, reader: ProviderResultReader) {
  if (reader.signal.aborted || reader.deadlineMs <= Date.now())
    return new ApimartTimeoutError("Provider recovery deadline expired");
  return error;
}
