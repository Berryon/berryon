import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { readGenerationExecutionSpec } from "@repo/generation-core";
import { extractImageTaskPayload, LAYERIZE_USER_CREDIT_CAP } from "@repo/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db";
import { agentMessages, generationDispatchOutbox, generationTasks } from "../db/schema";
import { getByokOverridesForUser } from "./byok-store";
import { escalateChildSafetyBlock } from "./generation-content-escalation";
import {
  constrainGenerationExecutionEngineToMigratedCapabilities,
  getGenerationExecutionEngine,
  getMigratedWorkflowProvider,
  getWorkflowCapabilityProvider,
} from "./generation-execution-engine";
import { attachGenerationExecutionSpec } from "./generation-execution-spec";
import { assertRetryMediaModerated } from "./generation-media-moderation";
import { GENERATION_PROMPT_POLICY_VERSION } from "./generation-prompt-policy";
import { dispatchGenerationTask } from "./generation-runtime-dispatch";
import { getCreditRecordTypeForTaskType } from "./generation-task-pricing";
import { addQueueMetadata } from "./generation-task-queue-metadata";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import {
  assertGenerationPromptAllowed,
  assertGenerationPromptModerated,
  assertGenerationSubmissionRateLimitTx,
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertProjectAccessTx,
  assertTextCompositionEngine,
  createActiveGenerationLimitError,
  GenerationTaskSubmissionError,
  getActiveTaskCountTx,
  getGenerationPlanEntitlementsTx,
  reserveCreditsForTaskTx,
} from "./generation-task-service-helpers";
import type { ProviderAvailabilityService } from "./image-provider-routing";
import {
  markComplimentaryReservationTx,
  resolveLayerizeBillingForSubmissionTx,
  withLayerizeBillingMetadata,
} from "./layerize-billing";
import { runWithUserMediaByok } from "./media-byok-context";
import { assertMediaResourceAccess, readVerifiedImageDimensions } from "./media-resource-access";
import { recordSecurityEvent } from "./security-audit";
import { isSelfHostMode } from "./self-host-mode";

type RetriedTask = Pick<
  typeof generationTasks.$inferSelect,
  "providerModel" | "requestPayload" | "type"
>;

import { getRetryCapability, taskResourceReferences } from "./generation-task-media-inputs";

export { getRetryCapability };

function preserveExecutionSpec(
  originalPayload: Record<string, unknown>,
  updatedPayload: Record<string, unknown>,
): Record<string, unknown> {
  return attachGenerationExecutionSpec(
    updatedPayload,
    readGenerationExecutionSpec(originalPayload),
  );
}

export function resolveRetryTaskRouting(
  task: RetriedTask,
  requestedExecutionEngine: ReturnType<typeof getGenerationExecutionEngine>,
) {
  const capability = getRetryCapability(task);
  return {
    executionEngine: constrainGenerationExecutionEngineToMigratedCapabilities({
      engine: requestedExecutionEngine,
      providerModel: task.providerModel,
      ...capability,
    }),
    migratedProvider: getMigratedWorkflowProvider({
      providerModel: task.providerModel,
      ...capability,
    }),
  };
}

export function retryRequiresDurableInput(
  task: RetriedTask,
  requestedExecutionEngine: ReturnType<typeof getGenerationExecutionEngine>,
): boolean {
  if (requestedExecutionEngine !== "cloudflare_workflow") return false;
  const capability = getRetryCapability(task);
  const capabilityProvider = getWorkflowCapabilityProvider({
    taskType: capability.taskType,
    providerModel: task.providerModel,
    mediaInputCount: capability.mediaInputs?.length ?? capability.referenceImages?.length ?? 0,
  });
  if (!capabilityProvider) return false;
  return (
    getMigratedWorkflowProvider({
      providerModel: task.providerModel,
      ...capability,
    }) === null
  );
}

export async function retryGenerationTasks(input: {
  userId: string;
  taskIds: string[];
  retryRequestId?: string;
  aiService: ProviderAvailabilityService;
}) {
  try {
    return await retryGenerationTasksInternal(input);
  } catch (error) {
    const rejected = error instanceof GenerationTaskSubmissionError && error.status < 500;
    const reason =
      error instanceof GenerationTaskSubmissionError
        ? (error.auditReason ?? error.code)
        : "INTERNAL_ERROR";
    await recordSecurityEvent({
      event: rejected ? "generation_retry_rejected" : "generation_failed",
      outcome: rejected ? "rejected" : "error",
      userId: input.userId,
      reason,
      policyVersion: GENERATION_PROMPT_POLICY_VERSION,
    });
    await escalateChildSafetyBlock({
      userId: input.userId,
      reason,
      policyVersion: GENERATION_PROMPT_POLICY_VERSION,
    });
    throw error;
  }
}

async function retryGenerationTasksInternal(input: {
  userId: string;
  taskIds: string[];
  retryRequestId?: string;
  aiService: ProviderAvailabilityService;
}) {
  if (input.taskIds.length === 0) return [];
  const requestedExecutionEngine = getGenerationExecutionEngine(input.userId);

  const retryInputs = await db
    .select()
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, input.userId),
        inArray(generationTasks.id, input.taskIds),
        inArray(generationTasks.status, ["failed", "cancelled"]),
      ),
    );
  if (retryInputs.length === 0) return [];
  if (
    retryInputs.some(
      (t) =>
        "metadata" in t.requestPayload &&
        t.requestPayload.metadata &&
        typeof t.requestPayload.metadata === "object" &&
        "deliverable" in t.requestPayload.metadata,
    )
  )
    throw new GenerationTaskSubmissionError(
      "Use the quoted slot retry",
      409,
      "DELIVERABLE_RETRY_REQUIRED",
    );
  const reviewedInputs = new Map(retryInputs.map((task) => [task.id, task]));
  const existingRetryKeys = new Set(
    input.retryRequestId && retryInputs.length > 0
      ? (
          await db
            .select({ idempotencyKey: generationTasks.idempotencyKey })
            .from(generationTasks)
            .where(
              and(
                eq(generationTasks.userId, input.userId),
                inArray(
                  generationTasks.idempotencyKey,
                  retryInputs.map((task) => `retry:${input.retryRequestId}:${task.id}`),
                ),
              ),
            )
        ).map((task) => task.idempotencyKey)
      : [],
  );
  if (
    requestedExecutionEngine !== "cloudflare_workflow" &&
    retryInputs.some((task) => task.providerModel === "bria-ad-delayer")
  ) {
    throw new GenerationTaskSubmissionError(
      "Bria AD Delayer requires the Workflow generation runtime",
      503,
      "MODEL_PROVIDER_UNAVAILABLE",
    );
  }
  for (const task of retryInputs) {
    assertGenerationPromptAllowed(task.requestPayload);
    if (
      task.type === "image_generate" &&
      !existingRetryKeys.has(`retry:${input.retryRequestId}:${task.id}`)
    ) {
      const tagged = extractImageTaskPayload(task.requestPayload);
      if (tagged.operation === "generate") {
        assertTextCompositionEngine(requestedExecutionEngine, Boolean(tagged.metadata?.exactText));
        assertImageGenerationParameters(
          tagged.payload,
          readGenerationExecutionSpec(task.requestPayload),
        );
        assertMidjourneyPromptLength(tagged.payload);
      }
    }
  }
  // Whole-batch wave: every task's reference images are checked concurrently instead of per task.
  await assertRetryMediaModerated({ userId: input.userId, tasks: retryInputs });
  for (const task of retryInputs) {
    await assertGenerationPromptModerated(task.requestPayload);
    await assertMediaResourceAccess(input.userId, taskResourceReferences(task));
    if (task.type === "image_generate") {
      const tagged = extractImageTaskPayload(task.requestPayload);
      if (tagged.operation === "upscale")
        await readVerifiedImageDimensions(tagged.payload.imageData);
    }
  }

  const userByok = isSelfHostMode()
    ? await getByokOverridesForUser(input.userId).catch(() => undefined)
    : undefined;

  const insertedTasks = await db.transaction(async (tx) => {
    const plan = await getGenerationPlanEntitlementsTx(tx, input.userId);
    const tasksToRetry = await tx
      .select()
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, input.userId),
          inArray(
            generationTasks.id,
            retryInputs.map((task) => task.id),
          ),
          inArray(generationTasks.status, ["failed", "cancelled"]),
        ),
      )
      .orderBy(
        asc(generationTasks.priority),
        asc(generationTasks.createdAt),
        asc(generationTasks.id),
      );

    if (tasksToRetry.length === 0) return [];
    // Only the exact inputs reviewed outside the transaction may be retried.
    for (const task of tasksToRetry) {
      const reviewed = reviewedInputs.get(task.id);
      if (
        !reviewed ||
        task.type !== reviewed.type ||
        task.providerModel !== reviewed.providerModel ||
        !isDeepStrictEqual(task.requestPayload, reviewed.requestPayload)
      ) {
        throw new GenerationTaskSubmissionError(
          "Task changed during review. Please retry again.",
          409,
          "GENERATION_RETRY_INPUT_CHANGED",
        );
      }
      assertGenerationPromptAllowed(task.requestPayload);
    }

    if (tasksToRetry.some((task) => retryRequiresDurableInput(task, requestedExecutionEngine))) {
      throw new GenerationTaskSubmissionError(
        "This legacy task contains inline media. Upload the media and submit a new command instead.",
        400,
        "GENERATION_INPUT_REUPLOAD_REQUIRED",
      );
    }

    const retryRouting = new Map(
      tasksToRetry.map(
        (task) => [task.id, resolveRetryTaskRouting(task, requestedExecutionEngine)] as const,
      ),
    );
    if (
      !input.retryRequestId &&
      [...retryRouting.values()].some(
        ({ executionEngine }) => executionEngine === "cloudflare_workflow",
      )
    ) {
      throw new GenerationTaskSubmissionError(
        "Retry request ID is required for Cloudflare Workflow submissions",
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
      );
    }

    const idempotencyKeyBySourceTaskId = new Map(
      tasksToRetry.map((task) => [
        task.id,
        input.retryRequestId ? `retry:${input.retryRequestId}:${task.id}` : null,
      ]),
    );
    const idempotencyKeys = [...idempotencyKeyBySourceTaskId.values()].filter(
      (key): key is string => key !== null,
    );
    const existingRetries =
      idempotencyKeys.length === 0
        ? []
        : await tx
            .select()
            .from(generationTasks)
            .where(
              and(
                eq(generationTasks.userId, input.userId),
                inArray(generationTasks.idempotencyKey, idempotencyKeys),
              ),
            );
    const existingByKey = new Map(
      existingRetries.flatMap((task) =>
        task.idempotencyKey ? [[task.idempotencyKey, task] as const] : [],
      ),
    );
    const newTaskCount = tasksToRetry.filter((task) => {
      const key = idempotencyKeyBySourceTaskId.get(task.id);
      return !key || !existingByKey.has(key);
    }).length;

    const activeTaskCount = await getActiveTaskCountTx(tx, input.userId);
    await assertGenerationSubmissionRateLimitTx(tx, input.userId, newTaskCount);
    const activeTaskLimit = plan.entitlements.maxActiveGenerationTasks;
    if (activeTaskCount + newTaskCount > activeTaskLimit) {
      throw createActiveGenerationLimitError({
        limit: activeTaskLimit,
        activeCount: activeTaskCount,
        upgradeAvailable: plan.effectiveTier !== "studio",
        requestedCount: newTaskCount,
      });
    }

    const retriedTasks: Array<typeof generationTasks.$inferSelect> = [];
    for (const task of tasksToRetry) {
      const idempotencyKey = idempotencyKeyBySourceTaskId.get(task.id) ?? null;
      const existing = idempotencyKey ? existingByKey.get(idempotencyKey) : null;
      if (existing) {
        // A client can submit an ordinary task under a retry-shaped key. Bind the replay to the
        // reviewed source's actual request; top-level billing metadata may differ across retries.
        const replayPayload: Record<string, unknown> = existing.requestPayload;
        const sourcePayload: Record<string, unknown> = task.requestPayload;
        if (
          existing.type !== task.type ||
          existing.providerModel !== task.providerModel ||
          replayPayload.operation !== sourcePayload.operation ||
          !isDeepStrictEqual(
            replayPayload.payload ?? replayPayload,
            sourcePayload.payload ?? sourcePayload,
          )
        ) {
          throw new GenerationTaskSubmissionError(
            "Retry request ID was already used for different inputs.",
            409,
            "IDEMPOTENCY_KEY_CONFLICT",
          );
        }
        retriedTasks.push(existing);
        continue;
      }

      if (task.projectId) {
        await assertProjectAccessTx(tx, {
          projectId: task.projectId,
          userId: input.userId,
        });
      }

      const routing = retryRouting.get(task.id);
      if (!routing) throw new Error("retry routing was not prepared");
      const { executionEngine, migratedProvider } = routing;
      const providerOverride =
        executionEngine === "cloudflare_workflow" ? (migratedProvider ?? undefined) : undefined;
      const prepared = await runWithUserMediaByok(userByok, () =>
        prepareStoredGenerationTaskSubmission({
          task,
          aiService: input.aiService,
          effectiveTier: plan.effectiveTier,
          providerOverride,
        }),
      );
      const provider = providerOverride ?? prepared.provider;
      const taggedImagePayload =
        task.type === "image_generate" ? extractImageTaskPayload(task.requestPayload) : null;
      const isDecompose = taggedImagePayload?.operation === "decompose";
      const isSeedreamLayerize = isDecompose && task.providerModel === "seedream-5-pro";
      const layerizeBilling = isSeedreamLayerize
        ? await resolveLayerizeBillingForSubmissionTx(tx, input.userId)
        : null;
      const creditsToReserve = layerizeBilling
        ? layerizeBilling.complimentary
          ? 0
          : LAYERIZE_USER_CREDIT_CAP
        : prepared.creditsToReserve;
      const requestPayloadWithBilling =
        layerizeBilling && "operation" in task.requestPayload
          ? withLayerizeBillingMetadata(task.requestPayload, layerizeBilling)
          : task.requestPayload;
      const requestPayload = preserveExecutionSpec(task.requestPayload, requestPayloadWithBilling);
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
          idempotencyKey,
          executionEngine,
          workflowInstanceId: executionEngine === "cloudflare_workflow" ? taskId : null,
          executionPhase: executionEngine === "cloudflare_workflow" ? "dispatching" : null,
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
            type: isDecompose ? "decompose" : getCreditRecordTypeForTaskType(task.type),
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

      if (executionEngine === "cloudflare_workflow") {
        await tx.insert(generationDispatchOutbox).values({
          taskId,
          workflowInstanceId: taskId,
        });
      }

      const [reservedTask] = await tx
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, insertedTask.id));
      // Keep the persisted message card attached to the new attempt, including after reload.
      if (task.projectId) {
        await tx
          .update(agentMessages)
          .set({
            content: sql`(
            SELECT jsonb_agg(CASE
              WHEN segment->>'type' = 'generation_task' AND segment->>'taskId' = ${task.id}
              THEN (segment - 'error' - 'results') || jsonb_build_object(
                'taskId', ${taskId}::text, 'status', 'queued')
              ELSE segment END ORDER BY ordinal)
            FROM jsonb_array_elements(${agentMessages.content}::jsonb) WITH ORDINALITY AS entry(segment, ordinal)
          )`,
          })
          .where(
            and(
              eq(agentMessages.projectId, task.projectId),
              eq(agentMessages.userId, task.userId),
              sql`${agentMessages.content}::jsonb @> ${JSON.stringify([{ type: "generation_task", taskId: task.id }])}::jsonb`,
            ),
          );
      }
      retriedTasks.push(reservedTask ?? insertedTask);
    }
    return retriedTasks;
  });

  for (const task of insertedTasks) {
    await recordSecurityEvent({
      event: "generation_retry_admitted",
      outcome: "allowed",
      userId: task.userId,
      taskId: task.id,
      source: task.source,
      model: task.providerModel,
      policyVersion: GENERATION_PROMPT_POLICY_VERSION,
    });
  }
  await Promise.all(insertedTasks.map((task) => dispatchGenerationTask(task)));
  return addQueueMetadata(insertedTasks);
}
