import type {
  BalanceLedgerType,
  EditVideo,
  GenerationTaskResult,
  LayerMetadata,
  TaggedImageTaskPayload,
} from "@repo/shared";
import {
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
  mediaKeyFromUrl,
} from "@repo/shared";
import { and, eq, or, sql } from "drizzle-orm";
import { db, isPgliteDriver } from "../db";
import { aiImages, aiUsageHistory, generationTasks } from "../db/schema";
import { clearDelivery, type Submission, saveSubmission } from "../worker/delivery-checkpoint";
import { reconcileAgentGenerationTaskOutcomeTx } from "./agent-generation-task-outcome";
import {
  consumeTaskReservation,
  refundTaskReservation,
  settleTaskReservation,
} from "./balance-service";
import type { ClaimedTaskExecutionPayload, TaskClaimFence } from "./generation-task-repository";
import { imageDeliveryChargeMicroUsd, imageDeliveryCounts } from "./image-delivery";
import { isAutomaticLayerize, settleLayerizeSuccessTx } from "./layerize-finalization";
import { publishRealtimeEvent } from "./realtime-bus";
import { isSelfHostMode } from "./self-host-mode";

interface UploadedImageAsset {
  compositionBaseUrl?: string;
  r2Key: string;
  r2Url: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  /**
   * Optional layer metadata for decompose results. Absent on regular
   * generate / upscale / bg_remove flows. When present, copied through to
   * generation_tasks.results[i].layerMetadata in finalizeGenerationTaskSuccess.
   */
  layerMetadata?: LayerMetadata;
}

interface UploadedVideoAsset {
  r2Key: string;
  r2Url: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  duration: number | null;
  resolution: string | null;
}

function getRefundLedgerTypeForTask(
  task: Pick<typeof generationTasks.$inferSelect, "requestPayload" | "type">,
): BalanceLedgerType {
  if (task.type !== "image_generate") return "video_refund";
  try {
    const tagged = extractImageTaskPayload(task.requestPayload);
    return tagged.operation === "decompose" ? "decompose_refund" : "generation_refund";
  } catch (error) {
    if (!isSelfHostMode()) throw error;
    return "generation_refund";
  }
}

function getOperationLabel(
  type: ClaimedTaskExecutionPayload["type"],
  tagged: TaggedImageTaskPayload | null,
): string {
  if (type === "video_edit") return "video-edit";
  if (type === "video_generate") return "text-to-video";
  if (!tagged) return "text-to-image";
  if (tagged.operation === "upscale") return "upscale";
  if (tagged.operation === "angle") return "angle";
  if (tagged.operation === "bg_remove") return "remove-background";
  if (tagged.operation === "vectorize") return "vectorize";
  if (tagged.operation === "decompose") return "decompose";
  if (tagged.operation === "expand") return "expand";
  if (tagged.operation === "inpaint") return "inpaint";
  return "text-to-image";
}

/**
 * aiImages row needs a prompt + model. For generate, use the user prompt and
 * user-selected model. For upscale/bg_remove we don't have a "prompt" concept
 * — synthesize a label so the row is queryable.
 */
function getAiImageLabels(
  tagged: TaggedImageTaskPayload,
  providerModel: string,
): { prompt: string; negativePrompt: string | null; model: string } {
  if (tagged.operation === "generate") {
    return {
      prompt: tagged.metadata?.displayPrompt ?? tagged.payload.prompt,
      negativePrompt: tagged.payload.negativePrompt ?? null,
      model: tagged.payload.model,
    };
  }
  if (tagged.operation === "upscale") {
    return {
      prompt: `Upscale ${tagged.payload.upscaleFactor}`,
      negativePrompt: null,
      model: providerModel,
    };
  }
  if (tagged.operation === "decompose") {
    return {
      prompt: "Decompose layers",
      negativePrompt: null,
      model: providerModel,
    };
  }
  if (tagged.operation === "angle")
    return { prompt: "Multi-angle", negativePrompt: null, model: providerModel };
  if (tagged.operation === "expand" || tagged.operation === "inpaint") {
    return {
      prompt: tagged.payload.prompt || "Expand image",
      negativePrompt: null,
      model: providerModel,
    };
  }
  if (tagged.operation === "vectorize") {
    return {
      prompt: "Vectorize image",
      negativePrompt: null,
      model: providerModel,
    };
  }
  return {
    prompt: "Remove background",
    negativePrompt: null,
    model: providerModel,
  };
}

function splitChargeAcrossAssets(totalMicroUsd: number, assetCount: number): number[] {
  if (assetCount <= 0) return [];

  const base = Math.floor(totalMicroUsd / assetCount);
  const remainder = totalMicroUsd % assetCount;

  return Array.from({ length: assetCount }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function publishLocalTaskEvents(
  task: Pick<ClaimedTaskExecutionPayload, "id" | "projectId" | "userId">,
  status: "succeeded" | "failed" | "cancelled",
) {
  if (!isPgliteDriver()) return;
  if (task.projectId) {
    publishRealtimeEvent(
      { kind: "generation_task", projectId: task.projectId, taskId: task.id, status },
      { crossProcess: false },
    );
  }
  publishRealtimeEvent(
    { kind: "generation_task_user", userId: task.userId, taskId: task.id, status },
    { crossProcess: false },
  );
}

export async function finalizeGenerationTaskSuccess(
  task: ClaimedTaskExecutionPayload,
  input:
    | {
        providerTaskId?: string | null;
        durationMs: number;
        providerRequestId?: string | null;
        images: UploadedImageAsset[];
      }
    | {
        providerTaskId?: string | null;
        providerRequestId?: string | null;
        durationMs: number;
        video: UploadedVideoAsset;
      },
) {
  const now = new Date();

  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
    if (task.type === "image_generate") {
      if (!("images" in input)) {
        throw new Error(`Expected image assets for task ${task.id}`);
      }

      const tagged = extractImageTaskPayload(task.requestPayload);
      const labels = getAiImageLabels(tagged, task.providerModel);
      const aspectRatio =
        tagged.operation === "generate" ? (tagged.payload.aspectRatio ?? null) : null;
      const imageSize = tagged.operation === "generate" ? (tagged.payload.imageSize ?? null) : null;
      const automaticLayerize = isAutomaticLayerize(task, tagged);
      // Layerize settles by layer count, which is never a requested image count.
      const delivery =
        !automaticLayerize && tagged.operation === "generate"
          ? imageDeliveryCounts(tagged.payload.numberOfImages, input.images.length)
          : null;
      const chargedMicroUsd = automaticLayerize
        ? await settleLayerizeSuccessTx(tx, {
            task,
            tagged,
            layerCount: input.images.length,
          })
        : imageDeliveryChargeMicroUsd(task.reservedMicroUsd, delivery);

      const chargeByImage = splitChargeAcrossAssets(chargedMicroUsd, input.images.length);
      const insertedImages = await tx
        .insert(aiImages)
        .values(
          input.images.map((image: UploadedImageAsset, index: number) => ({
            projectId: task.projectId,
            userId: task.userId,
            source: "ai",
            mediaType: "image" as const,
            prompt: labels.prompt,
            negativePrompt: labels.negativePrompt,
            model: labels.model,
            aspectRatio,
            imageSize,
            r2Key: image.r2Key,
            r2Url: image.r2Url,
            width: image.width,
            height: image.height,
            fileSize: image.fileSize,
            mimeType: image.mimeType,
            costMicroUsd: chargeByImage[index] ?? 0,
            status: "completed",
          })),
        )
        .returning({ id: aiImages.id });

      const [updatedTask] = await tx
        .update(generationTasks)
        .set({
          status: "succeeded",
          providerTaskId: input.providerTaskId ?? task.providerTaskId,
          providerRequestId: input.providerRequestId ?? task.providerRequestId ?? null,
          // Canonical field
          results: input.images.map(
            (img, index): GenerationTaskResult => ({
              mediaId: insertedImages[index]?.id ?? "",
              url: img.r2Url,
              ...(img.compositionBaseUrl ? { compositionBaseUrl: img.compositionBaseUrl } : {}),
              mediaType: "image",
              ...(img.mimeType ? { mimeType: img.mimeType } : {}),
              width: img.width,
              height: img.height,
              ...(img.layerMetadata ? { layerMetadata: img.layerMetadata } : {}),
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

      if (delivery && delivery.deliveredCount < delivery.requestedCount) {
        const settlement = await settleTaskReservation(
          {
            taskId: task.id,
            actualMicroUsd: chargedMicroUsd,
            refundType: "generation_refund",
            metadata: { providerModel: task.providerModel, ...delivery },
          },
          tx,
        );
        if (settlement?.chargedMicroUsd !== chargedMicroUsd) {
          throw new Error(`Could not settle partial image delivery for task ${task.id}`);
        }
        updatedTask.chargedMicroUsd = chargedMicroUsd;
        updatedTask.reservationStatus = "consumed";
      } else if (!automaticLayerize) {
        await consumeTaskReservation(task.id, tx);
      }

      await tx.insert(aiUsageHistory).values({
        userId: task.userId,
        projectId: task.projectId,
        imageId: insertedImages[0]?.id ?? null,
        operation: getOperationLabel(task.type, tagged),
        model: task.providerModel,
        provider: task.provider,
        chargedMicroUsd,
        durationMs: input.durationMs,
        success: true,
      });

      await clearDelivery(task.id, tx);
      await reconcileAgentGenerationTaskOutcomeTx(tx, task.id);

      if (task.projectId && !isPgliteDriver()) {
        const payload = JSON.stringify({
          kind: "generation_task",
          projectId: task.projectId,
          taskId: task.id,
          status: "succeeded",
        });
        await tx.execute(sql`SELECT pg_notify('berryon_realtime', ${payload})`);
      }
      const userPayload = JSON.stringify({
        kind: "generation_task_user",
        userId: task.userId,
        taskId: task.id,
        status: "succeeded",
      });
      await tx.execute(sql`SELECT pg_notify('berryon_realtime', ${userPayload})`);

      return { task: updatedTask };
    }

    if (!("video" in input)) {
      throw new Error(`Expected video asset for task ${task.id}`);
    }
    if (task.type === "video_edit" && !task.projectId) {
      throw new Error(`Video task ${task.id} is missing projectId`);
    }

    const taggedVideo =
      task.type === "video_generate" ? extractVideoTaskPayload(task.requestPayload) : undefined;
    const videoRequest =
      taggedVideo?.payload ?? extractVideoEditTaskPayload(task.requestPayload).payload;
    const sourceVideoUrl =
      task.type === "video_edit" ? (videoRequest as EditVideo).videoUrl : undefined;
    const sourceVideoKey =
      isSelfHostMode() && sourceVideoUrl ? mediaKeyFromUrl(sourceVideoUrl) : null;
    const sourceVideo =
      sourceVideoUrl && task.projectId
        ? await tx
            .select({ id: aiImages.id })
            .from(aiImages)
            .where(
              and(
                eq(aiImages.projectId, task.projectId),
                eq(aiImages.userId, task.userId),
                eq(aiImages.mediaType, "video"),
                sourceVideoKey
                  ? or(eq(aiImages.r2Url, sourceVideoUrl), eq(aiImages.r2Key, sourceVideoKey))
                  : eq(aiImages.r2Url, sourceVideoUrl),
              ),
            )
            .limit(1)
        : [];
    const [insertedVideo] = await tx
      .insert(aiImages)
      .values({
        projectId: task.projectId,
        userId: task.userId,
        source: "ai",
        mediaType: "video",
        prompt: taggedVideo?.metadata?.displayPrompt ?? videoRequest.prompt,
        model: videoRequest.model,
        aspectRatio: "aspectRatio" in videoRequest ? (videoRequest.aspectRatio ?? null) : null,
        resolution: input.video.resolution,
        sourceVideoId: sourceVideo[0]?.id ?? null,
        r2Key: input.video.r2Key,
        r2Url: input.video.r2Url,
        width: input.video.width,
        height: input.video.height,
        fileSize: input.video.fileSize,
        mimeType: input.video.mimeType,
        duration: input.video.duration,
        costMicroUsd: task.reservedMicroUsd,
        status: "completed",
      })
      .returning({ id: aiImages.id });

    const [updatedTask] = await tx
      .update(generationTasks)
      .set({
        status: "succeeded",
        providerTaskId: input.providerTaskId ?? task.providerTaskId,
        providerRequestId: input.providerRequestId ?? task.providerRequestId ?? null,
        // Canonical field
        results: [
          {
            mediaId: insertedVideo.id,
            url: input.video.r2Url,
            mediaType: "video",
            width: input.video.width,
            height: input.video.height,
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

    await consumeTaskReservation(task.id, tx);

    await tx.insert(aiUsageHistory).values({
      userId: task.userId,
      projectId: task.projectId,
      imageId: insertedVideo.id,
      operation: getOperationLabel(task.type, null),
      model: task.providerModel,
      provider: task.provider,
      chargedMicroUsd: task.reservedMicroUsd,
      durationMs: input.durationMs,
      success: true,
    });

    await clearDelivery(task.id, tx);
    await reconcileAgentGenerationTaskOutcomeTx(tx, task.id);

    if (task.projectId && !isPgliteDriver()) {
      const payload = JSON.stringify({
        kind: "generation_task",
        projectId: task.projectId,
        taskId: task.id,
        status: "succeeded",
      });
      await tx.execute(sql`SELECT pg_notify('berryon_realtime', ${payload})`);
    }
    const userPayload = JSON.stringify({
      kind: "generation_task_user",
      userId: task.userId,
      taskId: task.id,
      status: "succeeded",
    });
    await tx.execute(sql`SELECT pg_notify('berryon_realtime', ${userPayload})`);

    return { task: updatedTask };
  });
  if (result) publishLocalTaskEvents(result.task, "succeeded");
  return result;
}

export async function finalizeGenerationTaskFailure(
  claim: TaskClaimFence &
    Pick<
      ClaimedTaskExecutionPayload,
      "userId" | "projectId" | "type" | "provider" | "providerModel" | "providerRequestId"
    >,
  input: {
    errorCode: string;
    errorMessage: string;
    durationMs: number;
    providerRequestId?: string | null;
  },
  executor: Pick<typeof db, "transaction"> = db,
) {
  const now = new Date();

  const result = await executor.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
    const [task] = await tx
      .update(generationTasks)
      .set({
        status: "failed",
        providerRequestId: input.providerRequestId ?? claim.providerRequestId ?? null,
        errorCode: input.errorCode,
        errorMessage: input.errorMessage,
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

    if (task.reservationStatus === "reserved") {
      // refundTaskReservation owns the status flip from 'reserved' → 'refunded'.
      await refundTaskReservation(
        {
          taskId: task.id,
          refundType: getRefundLedgerTypeForTask(task),
          refundReason: "task_failed",
        },
        tx,
      );
    }

    // On failure we don't have requestPayload in scope (claim is pre-join);
    // fall back to coarse label derived from task.type. The exact operation
    // label is mostly used for analytics filtering and the loss is acceptable.
    await tx.insert(aiUsageHistory).values({
      userId: claim.userId,
      projectId: claim.projectId,
      operation: getOperationLabel(claim.type, null),
      model: claim.providerModel,
      provider: claim.provider,
      chargedMicroUsd: 0,
      durationMs: input.durationMs,
      success: false,
      errorCode: input.errorCode,
      errorMessage: input.errorMessage,
    });

    await clearDelivery(task.id, tx);
    await reconcileAgentGenerationTaskOutcomeTx(tx, task.id);

    if (task.projectId && !isPgliteDriver()) {
      const payload = JSON.stringify({
        kind: "generation_task",
        projectId: task.projectId,
        taskId: task.id,
        status: "failed",
      });
      await tx.execute(sql`SELECT pg_notify('berryon_realtime', ${payload})`);
    }
    const userPayload = JSON.stringify({
      kind: "generation_task_user",
      userId: task.userId,
      taskId: task.id,
      status: "failed",
    });
    await tx.execute(sql`SELECT pg_notify('berryon_realtime', ${userPayload})`);

    return task;
  });
  if (result) publishLocalTaskEvents(result, "failed");
  return result;
}

export async function recordGenerationTaskProviderRequestId(
  claim: TaskClaimFence,
  providerRequestId: string,
  submission?: Submission,
) {
  const trimmed = providerRequestId.trim();
  if (!trimmed) {
    return null;
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
    const [task] = await tx
      .update(generationTasks)
      .set({
        providerRequestId: trimmed,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(generationTasks.id, claim.id),
          eq(generationTasks.attemptCount, claim.attemptCount),
          eq(generationTasks.status, "running"),
        ),
      )
      .returning();

    if (task && submission) await saveSubmission(tx, claim, submission);
    return task ?? null;
  });
}

export type { UploadedImageAsset, UploadedVideoAsset };
