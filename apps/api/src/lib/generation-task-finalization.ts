import type {
  CreditRecordType,
  GenerateImage,
  GenerateVideo,
  GenerationTaskResult,
} from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { aiImages, aiUsageHistory, generationTasks } from "../db/schema";
import { addCredits } from "./credits-service";
import type { ClaimedTaskExecutionPayload, TaskClaimFence } from "./generation-task-repository";

interface UploadedImageAsset {
  r2Key: string;
  r2Url: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
}

interface UploadedVideoAsset {
  r2Key: string;
  r2Url: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  duration: number | null;
}

function getRefundCreditRecordTypeForTaskType(
  type: (typeof generationTasks.$inferSelect)["type"],
): CreditRecordType {
  return type === "image_generate" ? "generation_refund" : "video_refund";
}

function getOperationForTaskType(type: ClaimedTaskExecutionPayload["type"]) {
  return type === "image_generate" ? "text-to-image" : "text-to-video";
}

function splitCreditsAcrossAssets(totalCredits: number, assetCount: number): number[] {
  if (assetCount <= 0) return [];

  const base = Math.floor(totalCredits / assetCount);
  const remainder = totalCredits % assetCount;

  return Array.from({ length: assetCount }, (_, index) => base + (index < remainder ? 1 : 0));
}

export async function finalizeGenerationTaskSuccess(
  task: ClaimedTaskExecutionPayload,
  input:
    | {
        providerTaskId?: string | null;
        durationMs: number;
        images: UploadedImageAsset[];
      }
    | {
        providerTaskId?: string | null;
        durationMs: number;
        video: UploadedVideoAsset;
      },
) {
  const now = new Date();
  const requestPayload = task.requestPayload as GenerateImage | GenerateVideo;

  return db.transaction(async (tx) => {
    if (task.type === "image_generate") {
      if (!("images" in input)) {
        throw new Error(`Expected image assets for task ${task.id}`);
      }

      const imageRequest = requestPayload as GenerateImage;
      const creditsByImage = splitCreditsAcrossAssets(task.creditsReserved, input.images.length);
      const insertedImages = await tx
        .insert(aiImages)
        .values(
          input.images.map((image: UploadedImageAsset, index: number) => ({
            projectId: task.projectId,
            userId: task.userId,
            source: "ai",
            mediaType: "image" as const,
            prompt: imageRequest.prompt,
            negativePrompt: imageRequest.negativePrompt ?? null,
            model: imageRequest.model,
            aspectRatio: imageRequest.aspectRatio ?? null,
            imageSize: imageRequest.imageSize ?? null,
            r2Key: image.r2Key,
            r2Url: image.r2Url,
            width: image.width,
            height: image.height,
            fileSize: image.fileSize,
            mimeType: image.mimeType,
            creditsUsed: creditsByImage[index] ?? 0,
            status: "completed",
          })),
        )
        .returning({ id: aiImages.id });

      const [updatedTask] = await tx
        .update(generationTasks)
        .set({
          status: "succeeded",
          providerTaskId: input.providerTaskId ?? task.providerTaskId,
          creditsReservationStatus: sql`CASE
            WHEN ${generationTasks.creditsReservationStatus} = 'reserved'
              THEN 'consumed'::generation_task_credits_reservation_status
            ELSE ${generationTasks.creditsReservationStatus}
          END`,
          // Canonical field
          results: input.images.map(
            (img, index): GenerationTaskResult => ({
              mediaId: insertedImages[index]?.id ?? "",
              url: img.r2Url,
              mediaType: "image",
            }),
          ),
          // Legacy dual-write (drop after migration)
          resultImageId: insertedImages[0]?.id ?? null,
          resultImageIds: insertedImages.map((img) => img.id),
          resultUrls: input.images.map((img) => img.r2Url),
          errorCode: null,
          errorMessage: null,
          finishedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(generationTasks.id, task.id),
            eq(generationTasks.attemptCount, task.attemptCount),
            eq(generationTasks.status, "running"),
          ),
        )
        .returning();

      if (!updatedTask) {
        throw new Error(`Task ${task.id} claim was lost before success finalization`);
      }

      await tx.insert(aiUsageHistory).values({
        userId: task.userId,
        projectId: task.projectId,
        imageId: insertedImages[0]?.id ?? null,
        operation: getOperationForTaskType(task.type),
        model: task.providerModel,
        provider: task.provider,
        creditsCharged: task.creditsReserved,
        durationMs: input.durationMs,
        success: true,
      });

      return { task: updatedTask };
    }

    if (!("video" in input)) {
      throw new Error(`Expected video asset for task ${task.id}`);
    }

    const videoRequest = requestPayload as GenerateVideo;
    const [insertedVideo] = await tx
      .insert(aiImages)
      .values({
        projectId: task.projectId,
        userId: task.userId,
        source: "ai",
        mediaType: "video",
        prompt: videoRequest.prompt,
        model: videoRequest.model,
        aspectRatio: videoRequest.aspectRatio ?? null,
        r2Key: input.video.r2Key,
        r2Url: input.video.r2Url,
        width: input.video.width,
        height: input.video.height,
        fileSize: input.video.fileSize,
        mimeType: input.video.mimeType,
        duration: input.video.duration,
        creditsUsed: task.creditsReserved,
        status: "completed",
      })
      .returning({ id: aiImages.id });

    const [updatedTask] = await tx
      .update(generationTasks)
      .set({
        status: "succeeded",
        providerTaskId: input.providerTaskId ?? task.providerTaskId,
        creditsReservationStatus: sql`CASE
          WHEN ${generationTasks.creditsReservationStatus} = 'reserved'
            THEN 'consumed'::generation_task_credits_reservation_status
          ELSE ${generationTasks.creditsReservationStatus}
        END`,
        // Canonical field
        results: [
          {
            mediaId: insertedVideo.id,
            url: input.video.r2Url,
            mediaType: "video",
          } satisfies GenerationTaskResult,
        ],
        // Legacy dual-write (drop after migration)
        resultVideoId: insertedVideo.id,
        errorCode: null,
        errorMessage: null,
        finishedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(generationTasks.id, task.id),
          eq(generationTasks.attemptCount, task.attemptCount),
          eq(generationTasks.status, "running"),
        ),
      )
      .returning();

    if (!updatedTask) {
      throw new Error(`Task ${task.id} claim was lost before success finalization`);
    }

    await tx.insert(aiUsageHistory).values({
      userId: task.userId,
      projectId: task.projectId,
      imageId: insertedVideo.id,
      operation: getOperationForTaskType(task.type),
      model: task.providerModel,
      provider: task.provider,
      creditsCharged: task.creditsReserved,
      durationMs: input.durationMs,
      success: true,
    });

    return { task: updatedTask };
  });
}

export async function finalizeGenerationTaskFailure(
  claim: TaskClaimFence &
    Pick<
      ClaimedTaskExecutionPayload,
      "userId" | "projectId" | "type" | "provider" | "providerModel"
    >,
  input: {
    errorCode: string;
    errorMessage: string;
    durationMs: number;
  },
) {
  const now = new Date();

  return db.transaction(async (tx) => {
    const [task] = await tx
      .update(generationTasks)
      .set({
        status: "failed",
        errorCode: input.errorCode,
        errorMessage: input.errorMessage,
        creditsReservationStatus: sql`CASE
          WHEN ${generationTasks.creditsReservationStatus} = 'reserved'
            THEN 'refunded'::generation_task_credits_reservation_status
          ELSE ${generationTasks.creditsReservationStatus}
        END`,
        finishedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(generationTasks.id, claim.id),
          eq(generationTasks.attemptCount, claim.attemptCount),
          eq(generationTasks.status, "running"),
        ),
      )
      .returning();

    if (!task) {
      return null;
    }

    if (task.creditsReservationStatus === "refunded" && task.creditsReserved > 0) {
      await addCredits(
        task.userId,
        task.creditsReserved,
        getRefundCreditRecordTypeForTaskType(task.type),
        {
          taskId: task.id,
          creditsReservationStatus: "refunded",
          refundReason: "task_failed",
        },
        tx,
      );
    }

    await tx.insert(aiUsageHistory).values({
      userId: claim.userId,
      projectId: claim.projectId,
      operation: getOperationForTaskType(claim.type),
      model: claim.providerModel,
      provider: claim.provider,
      creditsCharged: 0,
      durationMs: input.durationMs,
      success: false,
      errorCode: input.errorCode,
      errorMessage: input.errorMessage,
    });

    return task;
  });
}

export type { UploadedImageAsset, UploadedVideoAsset };
