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

// A different claim may have committed while this worker was uploading. Preserve
// each referenced object independently, including the base of a composed image.
export async function reconcileGenerationUploads(
  task: ClaimedTaskExecutionPayload,
  objects: Map<string, string | undefined>,
  storage: Pick<IR2Service, "delete">,
  shared = false,
) {
  const current = await new GenerationTaskRepository().readStatusForCleanup(task.id);
  if (!current) return "unknown";
  const owned = current.status === "running" && current.attemptCount === task.attemptCount;
  // Another claim can be about to settle the very same checkpoint. Only
  // unshared uploads are disposable while the task is still active.
  if (shared && (current.status === "running" || current.status === "queued"))
    return owned ? "uncommitted" : "lost";
  const references = new Set<string>();
  if (current.status === "succeeded") {
    for (const result of current.results ?? []) {
      references.add(result.url);
      if (result.key) references.add(result.key);
      if (result.compositionBaseUrl) references.add(result.compositionBaseUrl);
    }
  }
  const disposable = [...objects].filter(
    ([key, url]) => !references.has(key) && !(url && references.has(url)),
  );
  await Promise.allSettled(disposable.map(([key]) => storage.delete(key)));
  if (current.status !== "succeeded") return owned ? "uncommitted" : "lost";
  return current.attemptCount === task.attemptCount && objects.size > 0 && !disposable.length
    ? "succeeded"
    : "lost";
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

  const objects = new Map<string, string | undefined>();
  try {
    for (const batch of batches) {
      const results = await Promise.allSettled(
        batch.map(async (image) => {
          if (image.compositionBase) {
            const attempt = randomUUID();
            const baseKey = `generation-results/${task.id}/${attempt}-logo/0`;
            const finalKey = `generation-results/${task.id}/${attempt}/0`;
            objects.set(baseKey, undefined);
            const base = await r2Service.upload({
              key: baseKey,
              data: image.compositionBase.imageData,
              contentType: image.compositionBase.mimeType,
            });
            objects.set(baseKey, base.url);
            objects.set(finalKey, undefined);
            const final = await r2Service.upload({
              key: finalKey,
              data: image.imageData,
              contentType: image.mimeType,
            });
            objects.set(finalKey, final.url);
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
          objects.set(key, undefined);
          const upload = await r2Service.upload({
            key,
            data: image.imageData,
            contentType: image.mimeType,
            metadata: {
              userId: task.userId,
              ...(task.projectId ? { projectId: task.projectId } : { taskId: task.id }),
            },
          });

          objects.set(key, upload.url);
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
    const outcome = await reconcileGenerationUploads(task, objects, r2Service);
    if (outcome !== "uncommitted") return outcome;
    throw error;
  }

  return uploadedImages;
}
