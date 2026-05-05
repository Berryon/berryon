import type { EditVideo, GenerateVideo, LayerMetadata } from "@repo/shared";
import { extractImageTaskPayload } from "@repo/shared";
import sharp from "sharp";
import { generateVideoKey } from "../routes/ai-images/helpers";
import type { IAIService, IR2Service } from "../services/types";
import type { TaskExecutionResult } from "../worker/execute-task";
import { DecomposeNoSubjectError } from "./decompose";
import type {
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoResult,
} from "./gemini-ai";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
} from "./generation-task-finalization";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";
import { createProviderRequestIdRecorder } from "./provider-request-id-recorder";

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

const MAX_TASK_ATTEMPTS = 3;

function isRetryableProviderError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return (
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("too many requests") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("temporarily unavailable") ||
    message.includes("econnreset") ||
    message.includes("network")
  );
}

function getVideoDimensions(aspectRatio?: string) {
  return aspectRatio === "9:16"
    ? { width: 720, height: 1280 }
    : aspectRatio === "1:1"
      ? { width: 1024, height: 1024 }
      : { width: 1280, height: 720 };
}

interface CreateTaskRunnerOptions {
  aiService: Pick<
    IAIService,
    | "generateImages"
    | "generateVideo"
    | "editVideo"
    | "upscaleImage"
    | "removeBackground"
    | "decomposeImage"
  >;
  r2Service: Pick<IR2Service, "upload" | "generateImageKey" | "delete">;
  providerConcurrency: number;
}

async function uploadGeneratedImages(
  task: ClaimedTaskExecutionPayload,
  images: GenerateImageResult[],
  r2Service: Pick<IR2Service, "upload" | "generateImageKey" | "delete">,
) {
  const uploadedImages: Array<{
    r2Key: string;
    r2Url: string;
    width: number;
    height: number;
    fileSize: number;
    mimeType: string;
    layerMetadata?: LayerMetadata;
  }> = [];

  try {
    for (const image of images) {
      const key = r2Service.generateImageKey(task.userId, task.projectId);
      const upload = await r2Service.upload({
        key,
        data: image.imageData,
        contentType: image.mimeType,
        metadata: {
          userId: task.userId,
          projectId: task.projectId,
        },
      });

      uploadedImages.push({
        r2Key: upload.key,
        r2Url: upload.url,
        width: image.width,
        height: image.height,
        fileSize: image.imageData.length,
        mimeType: image.mimeType,
        // Conditional spread: omit the field entirely when absent so we never
        // serialize { layerMetadata: undefined } into JSONB downstream.
        ...(image.layerMetadata ? { layerMetadata: image.layerMetadata } : {}),
      });
    }
  } catch (error) {
    await cleanupUploadedAssets(
      uploadedImages.map((image) => image.r2Key),
      r2Service,
    );
    throw error;
  }

  return uploadedImages;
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
  const key = generateVideoKey(task.projectId);
  const upload = await r2Service.upload({
    key,
    data: video.videoData,
    contentType: video.mimeType,
    metadata: {
      userId: task.userId,
      projectId: task.projectId,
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

async function cleanupUploadedAssets(keys: string[], r2Service: Pick<IR2Service, "delete">) {
  await Promise.allSettled(keys.map((key) => r2Service.delete(key)));
}

export function createFalTaskRunner(options: CreateTaskRunnerOptions) {
  const gate = new ConcurrencyGate(Math.max(1, options.providerConcurrency));

  return async function runTask(task: ClaimedTaskExecutionPayload): Promise<TaskExecutionResult> {
    const startedAt = Date.now();
    const providerRequest = createProviderRequestIdRecorder(task);

    if (task.type === "image_generate") {
      const tagged = extractImageTaskPayload(task.requestPayload);
      let generation: GenerateMultipleImagesResult;

      try {
        generation = await gate.run(async () => {
          if (tagged.operation === "upscale") {
            const result = await options.aiService.upscaleImage({
              imageData: tagged.payload.imageData,
              upscaleFactor: tagged.payload.upscaleFactor,
              onProviderRequestId: providerRequest.record,
            });
            providerRequest.record(result.providerRequestId);
            // UpscaleImageResult has no width/height — leave as 0 so downstream
            // aiImages row reflects that we don't know upscaled dimensions
            // until the client probes the R2 URL.
            return {
              images: [
                {
                  imageData: result.imageData,
                  width: 0,
                  height: 0,
                  mimeType: result.mimeType,
                  durationMs: result.durationMs,
                } satisfies GenerateImageResult,
              ],
              totalDurationMs: result.durationMs,
            };
          }

          if (tagged.operation === "bg_remove") {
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

          if (tagged.operation === "decompose") {
            const pipeline = await options.aiService.decomposeImage({
              imageUrl: tagged.payload.imageUrl,
              onProviderRequestId: providerRequest.record,
            });
            providerRequest.record(pipeline.providerRequestId);
            if (pipeline.layers.length === 0) {
              // Defense-in-depth — production decomposeImageViaFal already
              // throws DecomposeNoSubjectError when 0 layers come back from
              // Qwen, but a mock pipeline can return empty layers and we
              // want the same DECOMPOSE_NO_SUBJECT mapping in both cases.
              throw new DecomposeNoSubjectError();
            }
            const decomposeImages: GenerateImageResult[] = await Promise.all(
              pipeline.layers.map(async (layer) => {
                // The real Qwen pipeline emits valid PNGs, but mock buffers
                // (used in tests) aren't parseable. Tolerate the failure
                // and fall back to {0,0} dims rather than crashing the
                // whole task — width/height are informational on the
                // aiImages row and the client can re-probe via the R2 URL.
                let width = 0;
                let height = 0;
                try {
                  const meta = await sharp(layer.imageData).metadata();
                  width = meta.width ?? 0;
                  height = meta.height ?? 0;
                } catch (err) {
                  // Non-fatal — see comment above. Log so a real Qwen
                  // regression that ships non-PNG bytes is loud, not silent.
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
                  },
                };
              }),
            );
            return {
              images: decomposeImages,
              totalDurationMs: pipeline.totalDurationMs,
            };
          }

          const result = await options.aiService.generateImages({
            ...tagged.payload,
            onProviderRequestId: providerRequest.record,
          });
          providerRequest.record(result.providerRequestId);
          return result;
        });
      } catch (error) {
        await providerRequest.flush();
        // DECOMPOSE_NO_SUBJECT is a non-retryable user-input failure: the
        // pipeline confirmed no distinct subjects exist in the source
        // image. Retrying would just hit the same null result.
        if (error instanceof DecomposeNoSubjectError) {
          await finalizeGenerationTaskFailure(task, {
            errorCode: "DECOMPOSE_NO_SUBJECT",
            errorMessage: error.message,
            durationMs: Date.now() - startedAt,
            providerRequestId: providerRequest.current(),
          });
          return { status: "completed" };
        }

        if (isRetryableProviderError(error) && task.attemptCount < MAX_TASK_ATTEMPTS) {
          const message =
            error instanceof Error ? error.message : "Retryable provider execution failure";
          return {
            status: "retryable",
            errorCode: "PROVIDER_RETRYABLE",
            errorMessage: message,
          };
        }

        const message = error instanceof Error ? error.message : "Provider execution failed";
        const errorCode = isRetryableProviderError(error)
          ? "PROVIDER_MAX_RETRIES_EXCEEDED"
          : "PROVIDER_EXECUTION_FAILED";
        await finalizeGenerationTaskFailure(task, {
          errorCode,
          errorMessage: message,
          durationMs: Date.now() - startedAt,
          providerRequestId: providerRequest.current(),
        });

        return { status: "completed" };
      }
      await providerRequest.flush();

      const uploadedImages = await uploadGeneratedImages(
        task,
        generation.images,
        options.r2Service,
      );

      try {
        await finalizeGenerationTaskSuccess(task, {
          durationMs: generation.totalDurationMs,
          providerRequestId: providerRequest.current(),
          images: uploadedImages,
        });
      } catch (error) {
        await cleanupUploadedAssets(
          uploadedImages.map((image) => image.r2Key),
          options.r2Service,
        );
        throw error;
      }

      return { status: "completed" };
    }

    if (task.type === "video_edit") {
      const request = task.requestPayload as EditVideo;
      let generation: GenerateVideoResult;

      try {
        generation = await gate.run(() =>
          options.aiService.editVideo({
            ...request,
            onProviderRequestId: providerRequest.record,
          }),
        );
        providerRequest.record(generation.providerRequestId);
      } catch (error) {
        await providerRequest.flush();
        if (isRetryableProviderError(error) && task.attemptCount < MAX_TASK_ATTEMPTS) {
          const message =
            error instanceof Error ? error.message : "Retryable provider execution failure";
          return {
            status: "retryable",
            errorCode: "PROVIDER_RETRYABLE",
            errorMessage: message,
          };
        }

        const message = error instanceof Error ? error.message : "Provider execution failed";
        const errorCode = isRetryableProviderError(error)
          ? "PROVIDER_MAX_RETRIES_EXCEEDED"
          : "PROVIDER_EXECUTION_FAILED";
        await finalizeGenerationTaskFailure(task, {
          errorCode,
          errorMessage: message,
          durationMs: Date.now() - startedAt,
          providerRequestId: providerRequest.current(),
        });

        return { status: "completed" };
      }
      await providerRequest.flush();

      const uploadedVideo = await uploadGeneratedVideo(
        task,
        generation,
        {
          width: request.inputWidth,
          height: request.inputHeight,
          duration: request.inputDuration,
          resolution: request.resolution,
        },
        options.r2Service,
      );

      try {
        await finalizeGenerationTaskSuccess(task, {
          durationMs: generation.durationMs,
          providerRequestId: providerRequest.current(),
          video: uploadedVideo,
        });
      } catch (error) {
        await cleanupUploadedAssets([uploadedVideo.r2Key], options.r2Service);
        throw error;
      }

      return { status: "completed" };
    }

    const request = task.requestPayload as GenerateVideo;
    let generation: GenerateVideoResult;

    try {
      generation = await gate.run(() =>
        options.aiService.generateVideo({
          ...request,
          onProviderRequestId: providerRequest.record,
        }),
      );
      providerRequest.record(generation.providerRequestId);
    } catch (error) {
      await providerRequest.flush();
      if (isRetryableProviderError(error) && task.attemptCount < MAX_TASK_ATTEMPTS) {
        const message =
          error instanceof Error ? error.message : "Retryable provider execution failure";
        return {
          status: "retryable",
          errorCode: "PROVIDER_RETRYABLE",
          errorMessage: message,
        };
      }

      const message = error instanceof Error ? error.message : "Provider execution failed";
      const errorCode = isRetryableProviderError(error)
        ? "PROVIDER_MAX_RETRIES_EXCEEDED"
        : "PROVIDER_EXECUTION_FAILED";
      await finalizeGenerationTaskFailure(task, {
        errorCode,
        errorMessage: message,
        durationMs: Date.now() - startedAt,
        providerRequestId: providerRequest.current(),
      });

      return { status: "completed" };
    }
    await providerRequest.flush();

    const dimensions = getVideoDimensions(request.aspectRatio);
    const uploadedVideo = await uploadGeneratedVideo(
      task,
      generation,
      {
        width: dimensions.width,
        height: dimensions.height,
        duration: request.duration ?? null,
        resolution: request.resolution ?? null,
      },
      options.r2Service,
    );

    try {
      await finalizeGenerationTaskSuccess(task, {
        durationMs: generation.durationMs,
        providerRequestId: providerRequest.current(),
        video: uploadedVideo,
      });
    } catch (error) {
      await cleanupUploadedAssets([uploadedVideo.r2Key], options.r2Service);
      throw error;
    }

    return { status: "completed" };
  };
}
