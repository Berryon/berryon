import type { LayerMetadata } from "@repo/shared";
import type { IR2Service } from "../services/types";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";
import type { GenerateImageResult } from "./generation-types";

const IMAGE_UPLOAD_CONCURRENCY = 4;

type ImageUploadService = Pick<
  IR2Service,
  "upload" | "generateImageKey" | "generateProjectlessImageKey" | "delete"
>;

export async function uploadGeneratedImages(
  task: ClaimedTaskExecutionPayload,
  images: GenerateImageResult[],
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
  }> = [];

  const batches = Array.from(
    { length: Math.ceil(images.length / IMAGE_UPLOAD_CONCURRENCY) },
    (_, index) =>
      images.slice(index * IMAGE_UPLOAD_CONCURRENCY, (index + 1) * IMAGE_UPLOAD_CONCURRENCY),
  );

  try {
    for (const batch of batches) {
      const results = await Promise.allSettled(
        batch.map(async (image) => {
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
    await Promise.allSettled(uploadedImages.map((image) => r2Service.delete(image.r2Key)));
    throw error;
  }

  return uploadedImages;
}
