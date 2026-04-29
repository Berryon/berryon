import type { EditVideo, GenerateVideo } from "@repo/shared";
import { extractImageTaskPayload } from "@repo/shared";
import { generateVideoKey } from "../routes/ai-images/helpers";
import type { IAIService, IR2Service } from "../services/types";
import type { TaskExecutionResult } from "../worker/execute-task";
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
    "generateImages" | "generateVideo" | "editVideo" | "upscaleImage" | "removeBackground"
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

    if (task.type === "image_generate") {
      const tagged = extractImageTaskPayload(task.requestPayload);
      let generation: GenerateMultipleImagesResult;

      try {
        generation = await gate.run(async () => {
          if (tagged.operation === "upscale") {
            const result = await options.aiService.upscaleImage({
              imageData: tagged.payload.imageData,
              upscaleFactor: tagged.payload.upscaleFactor,
            });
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
            });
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

          return options.aiService.generateImages(tagged.payload);
        });
      } catch (error) {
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
        });

        return { status: "completed" };
      }

      const uploadedImages = await uploadGeneratedImages(
        task,
        generation.images,
        options.r2Service,
      );

      try {
        await finalizeGenerationTaskSuccess(task, {
          durationMs: generation.totalDurationMs,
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
        generation = await gate.run(() => options.aiService.editVideo(request));
      } catch (error) {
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
        });

        return { status: "completed" };
      }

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
      generation = await gate.run(() => options.aiService.generateVideo(request));
    } catch (error) {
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
      });

      return { status: "completed" };
    }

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
        video: uploadedVideo,
      });
    } catch (error) {
      await cleanupUploadedAssets([uploadedVideo.r2Key], options.r2Service);
      throw error;
    }

    return { status: "completed" };
  };
}
