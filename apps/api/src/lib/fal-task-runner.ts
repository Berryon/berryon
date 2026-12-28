import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { readGenerationExecutionSpec } from "@repo/generation-core";
import {
  type AIProvider,
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
  isCatalogVideoModelId,
  MUSE_VIDEO_2_MODEL_ID,
  videoEditDuration,
} from "@repo/shared";
import sharp from "sharp";
import { generateVideoKey } from "../routes/ai-images/helpers";
import type { IAIService, IR2Service } from "../services/types";
import {
  allowProviderRetry,
  beginProviderSubmission,
  type Delivery,
  fitsCheckpoint,
  loadDelivery,
  type ProviderRecovery,
  recoveryDeadline,
  saveDelivery,
  saveUploadedDelivery,
  type UploadedDelivery,
} from "../worker/delivery-checkpoint";
import type { TaskExecutionResult } from "../worker/execute-task";
import { ByokLookupError, getByokOverridesForUser, type UserByokCredentials } from "./byok-store";
import { DecomposeNoSubjectError } from "./decompose";
import {
  composeGeneratedImages,
  reconcileGenerationUploads,
  uploadGeneratedImages,
} from "./generated-image-upload";
import { readGeneratedVideoDimensions } from "./generated-video-dimensions";
import { resolveOutputModerationFailure } from "./generation-output-moderation";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
} from "./generation-task-finalization";
import {
  type ClaimedTaskExecutionPayload,
  deliveryFailure,
  MAX_TASK_ATTEMPTS,
  storageFailure,
} from "./generation-task-repository";
import { logImageGenerationProviderRequest } from "./generation-task-worker-logging";
import type {
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoResult,
} from "./generation-types";
import { prepareInpaintInputs } from "./inpaint-input-preparation";
import { credentialFingerprint, runWithUserMediaByok } from "./media-byok-context";
import { readMuseAssets } from "./muse-reference-assets";
import { museVideoSnapshots } from "./muse-reference-videos";
import { getProviderTaskFailure } from "./provider-errors";
import {
  isDefinitiveProviderFailure,
  legacyFalEndpoint,
  ProviderResultReader,
  recoveryError,
  supportsProviderRecovery,
  withProviderSignal,
} from "./provider-recovery";
import { createProviderRequestIdRecorder } from "./provider-request-id-recorder";
import { getProviderRetryDelayMs, isRetryableProviderError } from "./provider-retry";
import {
  prepareLegacyReferenceImageUrls,
  replaceReferenceUrlsInArray,
} from "./reference-image-preparation";
import { isSelfHostMode } from "./self-host-mode";

class ConcurrencyGate {
  private activeCount = 0;
  private waiters: Array<() => void> = [];

  constructor(private readonly limit: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();

    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  private async acquire() {
    if (this.activeCount < this.limit) {
      this.activeCount += 1;
      return;
    }

    await new Promise<void>((resolve) => {
      this.waiters.push(() => {
        this.activeCount += 1;
        resolve();
      });
    });
  }

  private release() {
    this.activeCount -= 1;
    const next = this.waiters.shift();
    next?.();
  }
}

// Bound replay memory across runner instances, including the upload itself.
const deliveryReplays = new ConcurrencyGate(4);

function getVideoDimensions(aspectRatio?: string) {
  return aspectRatio === "9:16"
    ? { width: 720, height: 1280 }
    : aspectRatio === "1:1"
      ? { width: 1024, height: 1024 }
      : { width: 1280, height: 720 };
}

interface CreateTaskRunnerOptions {
  shutdownSignal?: AbortSignal;
  aiService: Pick<
    IAIService,
    | "generateImages"
    | "generateVideo"
    | "editVideo"
    | "upscaleImage"
    | "removeBackground"
    | "expandImage"
    | "inpaintImage"
    | "decomposeImage"
  > & {
    angleImage?: IAIService["angleImage"];
    vectorizeImage?: IAIService["vectorizeImage"];
  };
  r2Service: Pick<
    IR2Service,
    "upload" | "generateImageKey" | "generateProjectlessImageKey" | "delete" | "readBytes"
  >;
  providerConcurrency: Readonly<Record<AIProvider, number>>;
  logger?: Pick<Console, "log">;
}

async function uploadGeneratedVideo(
  task: ClaimedTaskExecutionPayload,
  video: GenerateVideoResult,
  metadata: {
    width: number;
    height: number;
    duration: number | null;
    resolution: string | null;
  },
  r2Service: Pick<IR2Service, "upload" | "delete">,
) {
  const key = task.projectId
    ? generateVideoKey(task.projectId)
    : `users/${task.userId}/videos/${task.id}-${randomUUID()}.mp4`;
  const upload = await r2Service.upload({
    key,
    data: video.videoData,
    contentType: video.mimeType,
    metadata: {
      userId: task.userId,
      ...(task.projectId ? { projectId: task.projectId } : {}),
    },
  });

  return {
    r2Key: upload.key,
    r2Url: upload.url,
    width: metadata.width,
    height: metadata.height,
    fileSize: video.videoData.length,
    mimeType: video.mimeType,
    duration: metadata.duration,
    resolution: metadata.resolution,
  };
}

function retryRecovery(
  task: ClaimedTaskExecutionPayload,
  deadline: Date,
  error: unknown,
): TaskExecutionResult {
  return {
    status: "retryable",
    errorCode: "PROVIDER_RECOVERY_RETRY",
    errorMessage: "Waiting to retrieve the original provider result.",
    retryAfterMs: Math.min(
      getProviderRetryDelayMs(error, task.attemptCount),
      deadline.getTime() - Date.now(),
    ),
  };
}

function retryDelivery(task: ClaimedTaskExecutionPayload, deadline?: Date): TaskExecutionResult {
  return {
    status: "retryable",
    errorCode: "GENERATION_DELIVERY_RETRY",
    errorMessage: "Retrying delivery of the generated result.",
    retryAfterMs: Math.min(
      getProviderRetryDelayMs(null, task.attemptCount),
      deadline ? deadline.getTime() - Date.now() : Infinity,
    ),
  };
}

const unsupportedRecovery = {
  errorCode: "PROVIDER_RECOVERY_UNSUPPORTED",
  errorMessage:
    "This operation cannot recover the original result. Check the provider history before retrying.",
};

async function failDelivery(
  task: ClaimedTaskExecutionPayload,
  durationMs: number,
  providerRequestId?: string | null,
  failure = deliveryFailure,
): Promise<TaskExecutionResult> {
  const failed = await finalizeGenerationTaskFailure(task, {
    ...failure,
    durationMs,
    providerRequestId,
  });
  return failed ? { status: "failed", ...failure } : { status: "deferred" };
}

async function settleUploaded(
  task: ClaimedTaskExecutionPayload,
  assets: UploadedDelivery,
  storage: CreateTaskRunnerOptions["r2Service"],
  source: "fresh" | "bytes" | "receipt",
): Promise<TaskExecutionResult> {
  // A replay of checkpointed bytes already has durable recovery. A receipt
  // replay must never re-upload or delete objects a newer owner can adopt.
  const checkpoint = source === "fresh" ? await saveUploadedDelivery(task, assets) : "saved";
  if (checkpoint !== "lost") {
    try {
      await finalizeGenerationTaskSuccess(task, assets);
      return { status: "succeeded" };
    } catch {
      // A lost acknowledgement and a rollback look identical here.
    }
  }

  const objects = new Map<string, string | undefined>();
  if ("images" in assets) {
    for (const image of assets.images) {
      objects.set(image.r2Key, image.r2Url);
      if (image.baseKey) objects.set(image.baseKey, image.compositionBaseUrl);
    }
  } else {
    objects.set(assets.video.r2Key, assets.video.r2Url);
  }
  const shared = source !== "bytes" && checkpoint !== "lost";
  const outcome = await reconcileGenerationUploads(task, objects, storage, shared);
  if (outcome === "succeeded") return { status: "succeeded" };
  if (outcome === "lost" || checkpoint === "lost") return { status: "deferred" };
  if (checkpoint === "unknown") {
    // One last bounded write after a transient outage. The first write might
    // have committed, so a no-op here cannot authorize a delete or a refund.
    await saveUploadedDelivery(task, assets);
    return { status: "deferred" };
  }
  if (outcome === "unknown") return { status: "deferred" };
  const deadline = await recoveryDeadline(task, assets.providerRequestId);
  if (deadline ? deadline.getTime() > Date.now() : task.attemptCount < MAX_TASK_ATTEMPTS)
    return retryDelivery(task, deadline);

  const result = await failDelivery(
    task,
    assets.durationMs,
    assets.providerRequestId,
    deadline ? storageFailure : deliveryFailure,
  );
  if (shared && result.status === "failed") {
    await Promise.allSettled([...objects.keys()].map((key) => storage.delete(key)));
  }
  return result;
}

async function deliver(
  task: ClaimedTaskExecutionPayload,
  delivery: Delivery,
  storage: CreateTaskRunnerOptions["r2Service"],
  resumed = false,
): Promise<TaskExecutionResult> {
  const { durationMs, providerRequestId } = delivery;
  const upload = async () => {
    if ("video" in delivery) {
      return {
        video: await uploadGeneratedVideo(task, delivery.video, delivery.metadata, storage),
      };
    }
    const prepared = await composeGeneratedImages(task, delivery.images, storage);
    if ("failure" in prepared) return prepared;
    const images = await uploadGeneratedImages(task, prepared.images, storage);
    return typeof images === "string" ? images : { images };
  };

  try {
    // If we cannot resume on a later claim, retry once with the bytes in hand.
    const assets = await upload().catch(async (error) => {
      if (isSelfHostMode() && providerRequestId) throw error;
      if (fitsCheckpoint(delivery)) {
        if (task.attemptCount < MAX_TASK_ATTEMPTS) throw error;
      } else {
        await sleep(2_000 + Math.floor(Math.random() * 1_000));
      }
      return upload();
    });
    if (typeof assets === "string") {
      // If saving fails, the durable submitting state still prevents another generation.
      if (assets === "unknown" && !resumed) await saveDelivery(task, delivery);
      return { status: "deferred" };
    }
    if ("failure" in assets) {
      const failed = await finalizeGenerationTaskFailure(task, {
        ...assets.failure,
        durationMs,
        providerRequestId,
      });
      if (!failed) return { status: "deferred" };
      return { status: "failed", ...assets.failure };
    }
    return settleUploaded(
      task,
      { ...assets, durationMs, providerRequestId },
      storage,
      resumed ? "bytes" : "fresh",
    );
  } catch (error) {
    console.warn("[Worker] Could not deliver provider result", {
      taskId: task.id,
      attemptCount: task.attemptCount,
      error: error instanceof Error ? error.name : "UnknownError",
    });
    // Only a fenced owner can checkpoint or refund. Never resubmit a known
    // provider success just because it was too large or the checkpoint failed.
    const deadline = await recoveryDeadline(task, providerRequestId);
    if (deadline) {
      if (deadline.getTime() <= Date.now())
        return failDelivery(task, durationMs, providerRequestId, storageFailure);
      if (!resumed) await saveDelivery(task, delivery);
      return retryDelivery(task, deadline);
    }
    if (
      task.attemptCount < MAX_TASK_ATTEMPTS &&
      (resumed || (await saveDelivery(task, delivery)))
    ) {
      return retryDelivery(task);
    }
    return failDelivery(task, durationMs, providerRequestId);
  }
}

export function createFalTaskRunner(options: CreateTaskRunnerOptions) {
  const providerGates: Record<AIProvider, ConcurrencyGate> = {
    fal: new ConcurrencyGate(Math.max(1, options.providerConcurrency.fal)),
    apimart: new ConcurrencyGate(Math.max(1, options.providerConcurrency.apimart)),
  };
  const logger = options.logger ?? console;

  return async function runTask(task: ClaimedTaskExecutionPayload): Promise<TaskExecutionResult> {
    let savedRequest: ProviderRecovery | undefined;
    if (task.attemptCount > 1) {
      const replay = await deliveryReplays.run(async (): Promise<TaskExecutionResult | null> => {
        const saved = await loadDelivery(task);
        if (saved === "invalid") return failDelivery(task, 0);
        if (!saved) return null;
        if ("recovery" in saved) {
          savedRequest = saved.recovery;
          return null;
        }
        return "uploaded" in saved
          ? settleUploaded(task, saved.uploaded, options.r2Service, "receipt")
          : deliver(task, saved, options.r2Service, true);
      });
      if (replay) return replay;
    }

    if (
      savedRequest &&
      savedRequest.deadline.getTime() <= Date.now() &&
      task.errorCode === "GENERATION_DELIVERY_RETRY"
    ) {
      return failDelivery(task, 0, task.providerRequestId, storageFailure);
    }

    if (savedRequest && !supportsProviderRecovery(task))
      return failDelivery(task, 0, task.providerRequestId, unsupportedRecovery);
    const legacy =
      savedRequest && "legacyStartedAt" in savedRequest
        ? { provider: task.provider, startedAt: savedRequest.legacyStartedAt }
        : undefined;
    if (legacy && task.provider === "fal" && savedRequest) {
      try {
        savedRequest.falEndpoint = legacyFalEndpoint(task);
      } catch {
        return failDelivery(task, 0, task.providerRequestId, unsupportedRecovery);
      }
      if (!savedRequest.falEndpoint)
        return failDelivery(task, 0, task.providerRequestId, unsupportedRecovery);
    }
    const taskProvider =
      task.provider === "fal" || task.provider === "apimart" ? task.provider : undefined;
    let userByok: UserByokCredentials | undefined;
    try {
      userByok = await getByokOverridesForUser(task.userId, legacy);
      const blocked = taskProvider && userByok?.blockedProviders?.[taskProvider];
      if (blocked) throw new Error(blocked);
    } catch (error) {
      if (
        savedRequest &&
        error instanceof ByokLookupError &&
        savedRequest.deadline.getTime() > Date.now()
      ) {
        return retryRecovery(task, savedRequest.deadline, error);
      }
      const failure = {
        errorCode: "BYOK_CREDENTIALS_UNAVAILABLE",
        errorMessage: savedRequest
          ? "Could not verify the original provider key. Check the provider history before retrying."
          : "Could not load personal API keys. Check Settings and retry.",
      };
      await finalizeGenerationTaskFailure(task, { ...failure, durationMs: 0 });
      return { status: "failed", ...failure };
    }

    const providerRequest = createProviderRequestIdRecorder(task);
    const reader = savedRequest
      ? new ProviderResultReader(savedRequest, options.shutdownSignal)
      : undefined;
    const signal = reader?.signal ?? options.shutdownSignal;
    const runProviderTask = <T>(fn: () => Promise<T>) => {
      if (task.provider !== "fal" && task.provider !== "apimart") {
        throw new Error(`Unsupported generation provider: ${task.provider ?? "missing"}`);
      }
      return providerGates[task.provider].run(() => withProviderSignal(signal, fn));
    };

    const context = {
      ...userByok,
      taskProvider,
      signal,
      onFalAccepted: providerRequest.record,
    } as const;
    return runWithUserMediaByok(context, async () => {
      if (
        savedRequest &&
        !legacy &&
        savedRequest.credentials !== credentialFingerprint(task.provider)
      ) {
        const failure = {
          errorCode: "BYOK_CREDENTIALS_UNAVAILABLE",
          errorMessage:
            "The original provider key or endpoint is unavailable. Check the provider history before retrying.",
        };
        const failed = await finalizeGenerationTaskFailure(task, {
          ...failure,
          durationMs: 0,
          providerRequestId: task.providerRequestId,
        });
        return failed ? { status: "failed", ...failure } : { status: "deferred" };
      }
      const startedAt = Date.now();

      const lostClaim = new Error("Provider dispatch not authorized");
      let dispatched = false;
      // Waiting for capacity and preparing inputs may outlive the lease. Check
      // ownership inside the gate, immediately before entering the adapter.
      const authorizeDispatch = async () => {
        if (reader || signal?.aborted) throw lostClaim;
        if ((await beginProviderSubmission(task)) !== "saved" || signal?.aborted) throw lostClaim;
        dispatched = true;
      };
      // A poll or download error can look like a submission error. Once the
      // adapter accepted the task, or acceptance is ambiguous, never resubmit.
      const safeToRetry = (error: unknown) => {
        if (reader || !isRetryableProviderError(error)) return false;
        if (!dispatched) return true;
        return (
          !providerRequest.current() &&
          error instanceof Error &&
          "status" in error &&
          error.status === 429
        );
      };
      const handleProviderError = async (error: unknown): Promise<TaskExecutionResult | null> => {
        if (error === lostClaim || options.shutdownSignal?.aborted) return { status: "deferred" };
        const requestId = providerRequest.current();
        const deadline = savedRequest?.deadline ?? (await recoveryDeadline(task, requestId));
        if (
          deadline &&
          requestId &&
          deadline.getTime() > Date.now() &&
          !isDefinitiveProviderFailure(error, requestId)
        ) {
          if (!supportsProviderRecovery(task))
            return failDelivery(task, Date.now() - startedAt, requestId, unsupportedRecovery);
          return retryRecovery(task, deadline, error);
        }
        if (reader || deadline) {
          const failure = getProviderTaskFailure(reader ? recoveryError(error, reader) : error, {
            retryable: false,
            recovery: true,
          });
          const failed = await finalizeGenerationTaskFailure(task, {
            ...failure,
            durationMs: Date.now() - startedAt,
            providerRequestId: requestId,
          });
          return failed ? { status: "failed", ...failure } : { status: "deferred" };
        }
        if (!safeToRetry(error) || task.attemptCount >= MAX_TASK_ATTEMPTS) return null;
        if (dispatched && (await allowProviderRetry(task)) !== "saved")
          return { status: "deferred" };
        return {
          status: "retryable",
          errorCode: "PROVIDER_RETRYABLE",
          errorMessage:
            error instanceof Error ? error.message : "Retryable provider execution failure",
          retryAfterMs: getProviderRetryDelayMs(error, task.attemptCount),
        };
      };

      if (task.type === "image_generate") {
        const tagged = extractImageTaskPayload(task.requestPayload);
        let generation: GenerateMultipleImagesResult;

        try {
          generation = await runProviderTask(async () => {
            if (reader && tagged.operation !== "decompose") return reader.images(tagged);
            if (tagged.operation === "upscale") {
              await authorizeDispatch();
              const result = await options.aiService.upscaleImage({
                imageData: tagged.payload.imageData,
                upscaleFactor: tagged.payload.upscaleFactor,
                engine: tagged.payload.engine,
                targetResolution: tagged.payload.targetResolution,
                onProviderRequestId: providerRequest.record,
              });
              providerRequest.record(result.providerRequestId);
              const metadata = await sharp(result.imageData).metadata();
              if (!metadata.width || !metadata.height) {
                throw new Error("Upscale output dimensions could not be determined");
              }
              return {
                images: [
                  {
                    imageData: result.imageData,
                    width: metadata.width,
                    height: metadata.height,
                    mimeType: result.mimeType,
                    durationMs: result.durationMs,
                  } satisfies GenerateImageResult,
                ],
                totalDurationMs: result.durationMs,
              };
            }

            if (tagged.operation === "bg_remove") {
              await authorizeDispatch();
              const result = await options.aiService.removeBackground({
                imageData: tagged.payload.imageData,
                onProviderRequestId: providerRequest.record,
              });
              providerRequest.record(result.providerRequestId);
              return {
                images: [
                  {
                    imageData: result.imageData,
                    width: result.width,
                    height: result.height,
                    mimeType: result.mimeType,
                    durationMs: result.durationMs,
                  } satisfies GenerateImageResult,
                ],
                totalDurationMs: result.durationMs,
              };
            }

            if (tagged.operation === "vectorize") {
              if (!options.aiService.vectorizeImage) {
                throw new Error("Vectorize service is not configured");
              }
              await authorizeDispatch();
              const result = await options.aiService.vectorizeImage({
                imageData: tagged.payload.imageData,
                onProviderRequestId: providerRequest.record,
              });
              providerRequest.record(result.providerRequestId);
              return {
                images: [
                  {
                    imageData: result.imageData,
                    width: result.width,
                    height: result.height,
                    mimeType: result.mimeType,
                    durationMs: result.durationMs,
                  } satisfies GenerateImageResult,
                ],
                totalDurationMs: result.durationMs,
              };
            }

            if (tagged.operation === "inpaint") {
              const prepared =
                tagged.inputPreparation === "media-v1"
                  ? await prepareInpaintInputs(
                      tagged.payload.imageData,
                      tagged.payload.maskData,
                      task.id,
                      task.providerModel,
                    )
                  : tagged.payload;
              const preparedRefUrls =
                tagged.inputPreparation === "media-v1" && tagged.metadata?.preparedInputUrls?.length
                  ? await prepareLegacyReferenceImageUrls(
                      task.id,
                      tagged.metadata.preparedInputUrls,
                      "image",
                      options.r2Service,
                    )
                  : new Map<string, string>();
              await authorizeDispatch();
              const result = await options.aiService.inpaintImage({
                ...tagged.payload,
                ...prepared,
                ...(tagged.payload.referenceImages
                  ? {
                      referenceImages: replaceReferenceUrlsInArray(
                        tagged.payload.referenceImages,
                        preparedRefUrls,
                      ),
                    }
                  : {}),
                providerModel:
                  task.providerModel === "gpt-image-2-official"
                    ? "gpt-image-2-official"
                    : "nano-banana-3",
                onProviderRequestId: providerRequest.record,
              });
              return { images: [result], totalDurationMs: result.durationMs };
            }

            if (tagged.operation === "angle") {
              if (!options.aiService.angleImage)
                throw new Error("Multi-angle service is not configured");
              await authorizeDispatch();
              const result = await options.aiService.angleImage({
                ...tagged.payload,
                onProviderRequestId: providerRequest.record,
              });
              return { images: [result], totalDurationMs: result.durationMs };
            }

            if (tagged.operation === "expand") {
              await authorizeDispatch();
              const result = await options.aiService.expandImage({
                ...tagged.payload,
                providerModel: task.providerModel ?? undefined,
                onProviderRequestId: providerRequest.record,
              });
              return {
                images: [result],
                totalDurationMs: result.durationMs,
              };
            }

            if (tagged.operation === "decompose") {
              const decomposeModel =
                tagged.payload.model ??
                (task.providerModel === "seedream-5-pro" ||
                task.providerModel === "bria-ad-delayer" ||
                task.providerModel === "nano-banana-3"
                  ? task.providerModel
                  : "nano-banana-3");
              const params = {
                imageUrl: tagged.payload.imageUrl,
                model: decomposeModel,
                textMode: tagged.payload.textMode,
                prompt: tagged.payload.prompt,
                mode: tagged.payload.mode,
                onProviderRequestId: providerRequest.record,
              };
              if (!reader) await authorizeDispatch();
              const pipeline = reader
                ? await reader.layers(params)
                : await options.aiService.decomposeImage(params);
              providerRequest.record(pipeline.providerRequestId);
              if (pipeline.layers.length === 0) {
                throw new DecomposeNoSubjectError();
              }
              const decomposeImages: GenerateImageResult[] = await Promise.all(
                pipeline.layers.map(async (layer) => {
                  let width = 0;
                  let height = 0;
                  try {
                    const meta = await sharp(layer.imageData).metadata();
                    width = meta.width ?? 0;
                    height = meta.height ?? 0;
                  } catch (err) {
                    console.warn("[decompose] sharp.metadata failed for layer", {
                      layerIndex: layer.index,
                      layerType: layer.type,
                      err: err instanceof Error ? err.message : String(err),
                    });
                  }
                  return {
                    imageData: layer.imageData,
                    width,
                    height,
                    mimeType: layer.mimeType,
                    durationMs: pipeline.totalDurationMs,
                    layerMetadata: {
                      layerType: layer.type,
                      layerIndex: layer.index,
                      bbox: layer.bbox,
                      decompositionStrategy: pipeline.strategy ?? "seedream-layerize",
                      ...layer.metadata,
                      ...(decomposeModel === "bria-ad-delayer"
                        ? { textMode: tagged.payload.textMode ?? "svg" }
                        : {
                            processingMode:
                              tagged.payload.mode ??
                              (pipeline.strategy === "nano-banana-3" ? "quality" : "fast"),
                          }),
                      ...(layer.quality ? { quality: layer.quality } : {}),
                      ...(layer.name ? { name: layer.name } : {}),
                      ...(layer.description ? { description: layer.description } : {}),
                    },
                  };
                }),
              );
              return {
                images: decomposeImages,
                totalDurationMs: pipeline.totalDurationMs,
              };
            }

            logImageGenerationProviderRequest(task, tagged, logger);
            const preparedUrls =
              tagged.inputPreparation === "media-v1" && tagged.metadata?.preparedInputUrls?.length
                ? await prepareLegacyReferenceImageUrls(
                    task.id,
                    tagged.metadata.preparedInputUrls,
                    "image",
                    options.r2Service,
                  )
                : new Map<string, string>();
            await authorizeDispatch();
            const result = await options.aiService.generateImages({
              ...tagged.payload,
              ...(tagged.payload.referenceImages
                ? {
                    referenceImages: replaceReferenceUrlsInArray(
                      tagged.payload.referenceImages,
                      preparedUrls,
                    ),
                  }
                : {}),
              onProviderRequestId: providerRequest.record,
            });
            providerRequest.record(result.providerRequestId);
            return result;
          });
        } catch (error) {
          await providerRequest.flush();
          if (error instanceof DecomposeNoSubjectError) {
            const failure = { errorCode: "DECOMPOSE_NO_SUBJECT", errorMessage: error.message };
            await finalizeGenerationTaskFailure(task, {
              ...failure,
              durationMs: Date.now() - startedAt,
              providerRequestId: providerRequest.current(),
            });
            return { status: "failed", ...failure };
          }

          const retry = await handleProviderError(error);
          if (retry) return retry;

          const failure = getProviderTaskFailure(error, {
            retryable: safeToRetry(error),
          });
          await finalizeGenerationTaskFailure(task, {
            errorCode: failure.errorCode,
            errorMessage: failure.errorMessage,
            durationMs: Date.now() - startedAt,
            providerRequestId: providerRequest.current(),
          });

          return { status: "failed", ...failure };
        }
        await providerRequest.flush();

        // Gate before anything is written to storage: a blocked result is never uploaded, so there is
        // nothing to withhold, delete or reap afterwards, and the task fails with a refund.
        const failure = await resolveOutputModerationFailure(generation.images);
        if (failure) {
          await finalizeGenerationTaskFailure(task, {
            ...failure,
            durationMs: Date.now() - startedAt,
            providerRequestId: providerRequest.current(),
          });
          return { status: "failed", ...failure };
        }

        return deliver(
          task,
          {
            images: generation.images,
            durationMs: generation.totalDurationMs,
            providerRequestId: providerRequest.current(),
          },
          options.r2Service,
        );
      }

      if (task.type === "video_edit") {
        const taggedEdit = extractVideoEditTaskPayload(task.requestPayload);
        const request = taggedEdit.payload;
        let generation: GenerateVideoResult;

        try {
          generation = await runProviderTask(async () => {
            if (reader) return reader.video(request.model ?? task.providerModel, "edit");
            const preparedUrls =
              taggedEdit.inputPreparation === "media-v1" &&
              taggedEdit.metadata?.preparedInputUrls?.length
                ? await prepareLegacyReferenceImageUrls(
                    task.id,
                    taggedEdit.metadata.preparedInputUrls,
                    "video",
                    options.r2Service,
                  )
                : new Map<string, string>();
            await authorizeDispatch();
            const spec = readGenerationExecutionSpec(task.requestPayload);
            const clip =
              spec?.input.video_url ??
              (Array.isArray(spec?.input.video_urls) ? spec.input.video_urls[0] : undefined);
            if ("tool" in request && typeof clip !== "string")
              throw new Error("Missing verified video");
            const edit = { ...request, onProviderRequestId: providerRequest.record };
            if (typeof clip === "string") edit.videoUrl = clip;
            if (edit.referenceImages)
              edit.referenceImages = replaceReferenceUrlsInArray(
                edit.referenceImages,
                preparedUrls,
              );
            return options.aiService.editVideo(edit);
          });
          providerRequest.record(generation.providerRequestId);
        } catch (error) {
          await providerRequest.flush();
          const retry = await handleProviderError(error);
          if (retry) return retry;

          const failure = getProviderTaskFailure(error, {
            retryable: safeToRetry(error),
          });
          await finalizeGenerationTaskFailure(task, {
            errorCode: failure.errorCode,
            errorMessage: failure.errorMessage,
            durationMs: Date.now() - startedAt,
            providerRequestId: providerRequest.current(),
          });

          return { status: "failed", ...failure };
        }
        await providerRequest.flush();

        return deliver(
          task,
          {
            video: generation,
            durationMs: generation.durationMs,
            providerRequestId: providerRequest.current(),
            metadata: {
              ...(readGeneratedVideoDimensions(generation.videoData) ?? {
                width: request.inputWidth,
                height: request.inputHeight,
              }),
              duration: Math.round(videoEditDuration(request)),
              resolution: request.resolution,
            },
          },
          options.r2Service,
        );
      }

      const taggedVideo = extractVideoTaskPayload(task.requestPayload);
      let request = taggedVideo.payload;
      let generation: GenerateVideoResult;

      try {
        if (!reader && request.model === MUSE_VIDEO_2_MODEL_ID) {
          const spec = readGenerationExecutionSpec(task.requestPayload);
          request = readMuseAssets(request, spec);
          if (request.referenceVideos?.length)
            request.referenceVideos = museVideoSnapshots(spec, request.referenceVideos.length);
        }
        const catalogExecutionSpec =
          !reader && isCatalogVideoModelId(request.model)
            ? readGenerationExecutionSpec(task.requestPayload)
            : null;
        if (!reader && isCatalogVideoModelId(request.model) && !catalogExecutionSpec) {
          throw new Error("Catalog video task is missing its compiled execution spec");
        }
        generation = await runProviderTask(async () => {
          if (reader) return reader.video(request.model ?? task.providerModel, "generation");
          const preparedUrls =
            taggedVideo.inputPreparation === "media-v1" &&
            taggedVideo.metadata?.preparedInputUrls?.length
              ? await prepareLegacyReferenceImageUrls(
                  task.id,
                  taggedVideo.metadata.preparedInputUrls,
                  "video",
                  options.r2Service,
                )
              : new Map<string, string>();
          await authorizeDispatch();
          return options.aiService.generateVideo({
            ...request,
            ...(catalogExecutionSpec ? { executionSpec: catalogExecutionSpec } : {}),
            ...(request.referenceImages
              ? {
                  referenceImages: replaceReferenceUrlsInArray(
                    request.referenceImages,
                    preparedUrls,
                  ),
                }
              : {}),
            ...(request.startImage
              ? { startImage: preparedUrls.get(request.startImage) ?? request.startImage }
              : {}),
            ...(request.endImage
              ? { endImage: preparedUrls.get(request.endImage) ?? request.endImage }
              : {}),
            onProviderRequestId: providerRequest.record,
          });
        });
        providerRequest.record(generation.providerRequestId);
      } catch (error) {
        await providerRequest.flush();
        const retry = await handleProviderError(error);
        if (retry) return retry;

        const failure = getProviderTaskFailure(error, {
          retryable: safeToRetry(error),
        });
        await finalizeGenerationTaskFailure(task, {
          errorCode: failure.errorCode,
          errorMessage: failure.errorMessage,
          durationMs: Date.now() - startedAt,
          providerRequestId: providerRequest.current(),
        });

        return { status: "failed", ...failure };
      }
      await providerRequest.flush();

      return deliver(
        task,
        {
          video: generation,
          durationMs: generation.durationMs,
          providerRequestId: providerRequest.current(),
          metadata: {
            ...(readGeneratedVideoDimensions(generation.videoData) ??
              getVideoDimensions(request.aspectRatio)),
            duration: request.duration ?? null,
            resolution: request.resolution ?? null,
          },
        },
        options.r2Service,
      );
    });
  };
}
