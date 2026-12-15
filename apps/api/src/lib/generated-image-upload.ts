import { randomUUID } from "node:crypto";
import { extractImageTaskPayload, type LayerMetadata, MAX_UPLOAD_SIZE } from "@repo/shared";
import type { IR2Service } from "../services/types";
import { resolveOutputModerationFailure } from "./generation-output-moderation";
import {
  type ClaimedTaskExecutionPayload,
  GenerationTaskRepository,
} from "./generation-task-repository";
import type { GenerateImageResult } from "./generation-types";
import { compositeLogo } from "./logo-composition";
import { mediaResourceKey } from "./media-resource-access";

const IMAGE_UPLOAD_CONCURRENCY = 4;

type ImageUploadService = Pick<
  IR2Service,
  "upload" | "generateImageKey" | "generateProjectlessImageKey" | "delete" | "readBytes"
>;

type PreparedImage = GenerateImageResult & { compositionBase?: GenerateImageResult };

/** The caller has already moderated the base images, including on checkpoint replay. */
export async function composeGeneratedImages(
  task: ClaimedTaskExecutionPayload,
  images: GenerateImageResult[],
  r2Service: Pick<IR2Service, "readBytes">,
): Promise<{ failure: { errorCode: string; errorMessage: string } } | { images: PreparedImage[] }> {
  const exactLogo = extractImageTaskPayload(task.requestPayload).metadata?.exactLogo;
  if (!exactLogo) return { images };

  const logo = await r2Service.readBytes(mediaResourceKey(exactLogo.logoUrl), MAX_UPLOAD_SIZE);
  const composed: PreparedImage[] = [];
  for (const image of images) {
    const result = await compositeLogo(image.imageData, logo, exactLogo);
    composed.push({
      ...image,
      imageData: result.data,
      mimeType: result.mimeType,
      width: result.info.width,
      height: result.info.height,
      compositionBase: image,
    });
  }
  const failure = await resolveOutputModerationFailure(composed, { requireVerdict: true });
  return failure ? { failure } : { images: composed };
}

export async function uploadGeneratedImages(
  task: ClaimedTaskExecutionPayload,
  images: PreparedImage[],
  r2Service: ImageUploadService,
) {
  const uploadedImages: Array<{
    r2Key: string;
    r2Url: string;
    width: number;
    height: number;
    fileSize: number;
    mimeType: string;
    layerMetadata?: LayerMetadata;
    compositionBaseUrl?: string;
    baseKey?: string;
  }> = [];

  const batches = Array.from(
    { length: Math.ceil(images.length / IMAGE_UPLOAD_CONCURRENCY) },
    (_, index) =>
      images.slice(index * IMAGE_UPLOAD_CONCURRENCY, (index + 1) * IMAGE_UPLOAD_CONCURRENCY),
  );

  const compositionKeys: string[] = [];
  try {
    for (const batch of batches) {
      const results = await Promise.allSettled(
        batch.map(async (image) => {
          if (image.compositionBase) {
            const attempt = randomUUID();
            const baseKey = `generation-results/${task.id}/${attempt}-logo/0`;
            const finalKey = `generation-results/${task.id}/${attempt}/0`;
            compositionKeys.push(baseKey, finalKey);
            const base = await r2Service.upload({
              key: baseKey,
              data: image.compositionBase.imageData,
              contentType: image.compositionBase.mimeType,
            });
            const final = await r2Service.upload({
              key: finalKey,
              data: image.imageData,
              contentType: image.mimeType,
            });
            return {
              baseKey,
              compositionBaseUrl: base.url,
              r2Key: final.key,
              r2Url: final.url,
              width: image.width,
              height: image.height,
              fileSize: image.imageData.length,
              mimeType: image.mimeType,
            };
          }
          const key = task.projectId
            ? r2Service.generateImageKey(task.userId, task.projectId, image.mimeType)
            : r2Service.generateProjectlessImageKey(task.userId, task.id, image.mimeType);
          const upload = await r2Service.upload({
            key,
            data: image.imageData,
            contentType: image.mimeType,
            metadata: {
              userId: task.userId,
              ...(task.projectId ? { projectId: task.projectId } : { taskId: task.id }),
            },
          });

          return {
            r2Key: upload.key,
            r2Url: upload.url,
            width: image.width,
            height: image.height,
            fileSize: image.imageData.length,
            mimeType: image.mimeType,
            ...(image.layerMetadata ? { layerMetadata: image.layerMetadata } : {}),
          };
        }),
      );

      const failed = results.find((result) => result.status === "rejected");
      for (const result of results) {
        if (result.status === "fulfilled") uploadedImages.push(result.value);
      }
      if (failed?.status === "rejected") throw failed.reason;
    }
  } catch (error) {
    const keys = [...new Set([...compositionKeys, ...uploadedImages.map((image) => image.r2Key)])];
    if (keys.length) {
      const status = await new GenerationTaskRepository().readStatusForCleanup(task.id);
      if (status && status !== "succeeded") {
        await Promise.allSettled(keys.map((key) => r2Service.delete(key)));
      }
    }
    throw error;
  }

  return uploadedImages;
}
