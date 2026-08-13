import { randomUUID } from "node:crypto";
import { LAYERIZE_USER_CREDIT_CAP } from "@repo/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { generationTasks } from "../db/schema";
import { getCreditRecordTypeForTaskType } from "./generation-task-pricing";
import { addQueueMetadata } from "./generation-task-queue-metadata";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import {
  GenerationTaskSubmissionError,
  assertProjectAccessTx,
  createActiveGenerationLimitError,
  getActiveTaskCountTx,
  getGenerationPlanEntitlementsTx,
  reserveCreditsForTaskTx,
} from "./generation-task-service-helpers";
import type { ProviderAvailabilityService } from "./image-provider-routing";
import {
  getLayerizeBillingFromPayload,
  markComplimentaryReservationTx,
  resolveLayerizeBillingForSubmissionTx,
  withLayerizeBillingMetadata,
} from "./layerize-billing";

export async function retryGenerationTasks(input: {
  userId: string;
  taskIds: string[];
  aiService: ProviderAvailabilityService;
}) {
  if (input.taskIds.length === 0) return [];

  const insertedTasks = await db.transaction(async (tx) => {
    const plan = await getGenerationPlanEntitlementsTx(tx, input.userId);
    const tasksToRetry = await tx
      .select()
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, input.userId),
          inArray(generationTasks.id, input.taskIds),
          eq(generationTasks.status, "failed"),
        ),
      )
      .orderBy(
        asc(generationTasks.priority),
        asc(generationTasks.createdAt),
        asc(generationTasks.id),
      );

    if (tasksToRetry.length === 0) return [];

    const activeTaskCount = await getActiveTaskCountTx(tx, input.userId);
    const activeTaskLimit = plan.entitlements.maxActiveGenerationTasks;
    if (activeTaskCount + tasksToRetry.length > activeTaskLimit) {
      throw createActiveGenerationLimitError({
        limit: activeTaskLimit,
        activeCount: activeTaskCount,
        upgradeAvailable: plan.effectiveTier !== "studio",
        requestedCount: tasksToRetry.length,
      });
    }

    const retriedTasks: Array<typeof generationTasks.$inferSelect> = [];
    for (const task of tasksToRetry) {
      if (task.projectId) {
        await assertProjectAccessTx(tx, {
          projectId: task.projectId,
          userId: input.userId,
        });
      }

      const prepared = await prepareStoredGenerationTaskSubmission({
        task,
        aiService: input.aiService,
        effectiveTier: plan.effectiveTier,
      });
      const provider = prepared.provider;
      const isLayerize = getLayerizeBillingFromPayload(task.requestPayload) !== null;
      const layerizeBilling = isLayerize
        ? await resolveLayerizeBillingForSubmissionTx(tx, input.userId)
        : null;
      const creditsToReserve = layerizeBilling
        ? layerizeBilling.complimentary
          ? 0
          : LAYERIZE_USER_CREDIT_CAP
        : prepared.creditsToReserve;
      const requestPayload =
        layerizeBilling && "operation" in task.requestPayload
          ? withLayerizeBillingMetadata(task.requestPayload, layerizeBilling)
          : task.requestPayload;
      const taskId = randomUUID();
      const [insertedTask] = await tx
        .insert(generationTasks)
        .values({
          id: taskId,
          projectId: task.projectId,
          userId: input.userId,
          type: task.type,
          source: task.source,
          status: "queued",
          priority: plan.entitlements.queuePriority,
          requestPayload,
          provider,
          providerModel: task.providerModel,
        })
        .returning();

      try {
        if (creditsToReserve === 0 && layerizeBilling?.complimentary) {
          await markComplimentaryReservationTx(tx, taskId);
        } else {
          await reserveCreditsForTaskTx(tx, {
            userId: input.userId,
            taskId,
            amount: creditsToReserve,
            type: layerizeBilling ? "decompose" : getCreditRecordTypeForTaskType(task.type),
            metadata: {
              ...(task.projectId ? { projectId: task.projectId } : {}),
              taskType: task.type,
              provider,
              providerModel: task.providerModel,
            },
          });
        }
      } catch (error) {
        if (error instanceof Error && error.message === "Insufficient credits") {
          throw new GenerationTaskSubmissionError(
            "Insufficient credits to submit generation task",
            402,
            "INSUFFICIENT_CREDITS",
          );
        }
        throw error;
      }

      const [reservedTask] = await tx
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, insertedTask.id));
      retriedTasks.push(reservedTask ?? insertedTask);
    }
    return retriedTasks;
  });

  return addQueueMetadata(insertedTasks);
}
