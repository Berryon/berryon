import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type GenerationExecutionSpec, readGenerationExecutionSpec } from "@repo/generation-core";
import {
  extractImageTaskPayload,
  extractVideoTaskPayload,
  MUSE_VIDEO_2_MODEL_ID,
} from "@repo/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db";
import {
  agentMessages,
  desktopTaskRoutes,
  generationDispatchOutbox,
  generationTasks,
} from "../db/schema";
import { getByokOverridesForUser } from "./byok-store";
import { pinTaskRoute } from "./desktop-ai-routing";
import {
  desktopAccountMissing,
  desktopRoute,
  isDesktopCloud,
  withDesktopRoute,
} from "./desktop-cloud-session";
import { escalateChildSafetyBlock } from "./generation-content-escalation";
import {
  constrainGenerationExecutionEngineToMigratedCapabilities,
  getGenerationExecutionEngine,
  getMigratedWorkflowProvider,
  getWorkflowCapabilityProvider,
} from "./generation-execution-engine";
import { attachGenerationExecutionSpec } from "./generation-execution-spec";
import { assertRetryMediaModerated } from "./generation-media-moderation";
import { getGenerationPromptPolicyVersion } from "./generation-prompt-policy";
import { dispatchGenerationTask } from "./generation-runtime-dispatch";
import { getLedgerTypeForTaskType } from "./generation-task-pricing";
import { addQueueMetadata } from "./generation-task-queue-metadata";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import {
  assertGenerationPromptAllowed,
  assertGenerationPromptModerated,
  assertGenerationSubmissionRateLimitTx,
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertModelNotRetired,
  assertProjectAccessTx,
  BACKEND_ACTIVE_TASK_LIMIT,
  createActiveGenerationLimitError,
  GenerationTaskSubmissionError,
  getActiveTaskCountTx,
  lockUserForGenerationTx,
  reserveTaskChargeTx,
} from "./generation-task-service-helpers";
import type { ProviderAvailabilityService } from "./image-provider-routing";
import { withoutLegacyLayerizeBilling } from "./layerize-billing";
import { runWithUserMediaByok } from "./media-byok-context";
import { assertMediaResourceAccess, readVerifiedImageDimensions } from "./media-resource-access";
import { readMuseAssets } from "./muse-reference-assets";
import { refreshMuseVideoSnapshots } from "./muse-reference-videos";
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
  refreshedSpec?: GenerationExecutionSpec,
): Record<string, unknown> {
  return attachGenerationExecutionSpec(
    updatedPayload,
    refreshedSpec ?? readGenerationExecutionSpec(originalPayload),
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
    return await withDesktopRoute(desktopRoute(), () => retryGenerationTasksInternal(input));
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
      policyVersion: getGenerationPromptPolicyVersion(),
    });
    await escalateChildSafetyBlock({
      userId: input.userId,
      reason,
      policyVersion: getGenerationPromptPolicyVersion(),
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
    !isSelfHostMode() &&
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
    if (existingRetryKeys.has(`retry:${input.retryRequestId}:${task.id}`)) continue;
    assertModelNotRetired(task.providerModel);
    if (task.type === "image_generate") {
      const tagged = extractImageTaskPayload(task.requestPayload);
      if (tagged.operation === "generate") {
        assertImageGenerationParameters(
          tagged.payload,
          readGenerationExecutionSpec(task.requestPayload),
        );
        assertMidjourneyPromptLength(tagged.payload);
      }
    }
  }
  const refreshedSpecs = new Map<string, GenerationExecutionSpec>();

  for (const task of retryInputs) {
    await assertGenerationPromptModerated(task.requestPayload);
    await assertMediaResourceAccess(input.userId, taskResourceReferences(task));
    if (
      !isDesktopCloud() &&
      task.type === "video_generate" &&
      task.providerModel === MUSE_VIDEO_2_MODEL_ID &&
      !existingRetryKeys.has(`retry:${input.retryRequestId}:${task.id}`)
    ) {
      const refreshed = await refreshMuseVideoSnapshots(input.userId, task.requestPayload);
      if (refreshed) refreshedSpecs.set(task.id, refreshed);
    }
    if (task.type === "image_generate") {
      const tagged = extractImageTaskPayload(task.requestPayload);
      if (tagged.operation === "upscale" || tagged.operation === "angle")
        await readVerifiedImageDimensions(tagged.payload.imageData);
    }
  }

  await assertRetryMediaModerated({
    userId: input.userId,
    tasks: retryInputs.map((task) => {
      const spec = refreshedSpecs.get(task.id);
      if (!spec) return task;
      const tagged = extractVideoTaskPayload(task.requestPayload);
      return {
        ...task,
        requestPayload: { ...tagged, payload: readMuseAssets(tagged.payload, spec) },
      };
    }),
  });

  const cloud = isDesktopCloud();
  if (desktopAccountMissing())
    throw new GenerationTaskSubmissionError("Sign in to Berryon", 401, "CLOUD_SIGN_IN_REQUIRED");
  const userByok = cloud ? undefined : await getByokOverridesForUser(input.userId);

  const insertedTasks = await db.transaction(async (tx) => {
    await lockUserForGenerationTx(tx, input.userId);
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
    const activeTaskLimit = BACKEND_ACTIVE_TASK_LIMIT;
    if (activeTaskCount + newTaskCount > activeTaskLimit) {
      throw createActiveGenerationLimitError({
        limit: activeTaskLimit,
        activeCount: activeTaskCount,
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
      const [original] = cloud
        ? await tx.select().from(desktopTaskRoutes).where(eq(desktopTaskRoutes.taskId, task.id))
        : [];
      if (
        cloud &&
        (original?.accountId !== desktopRoute().accountId || original?.approvedMicroUsd == null)
      )
        throw new GenerationTaskSubmissionError(
          "Review the price for this account before retrying",
          409,
          "PRICE_CHANGED",
        );
      const prepared = cloud
        ? {
            provider: "desktop_cloud",
            microUsdToReserve: 0,
            pricingVersion: "desktop",
            quote: null,
          }
        : await runWithUserMediaByok(userByok, () =>
            prepareStoredGenerationTaskSubmission({
              task,
              aiService: input.aiService,
              providerOverride,
            }),
          );
      if (!isSelfHostMode() && prepared.microUsdToReserve > task.reservedMicroUsd) {
        throw new GenerationTaskSubmissionError(
          "Price increased. Start a new generation to review the current price.",
          409,
          "QUOTE_CHANGED",
          { microUsd: prepared.microUsdToReserve },
        );
      }
      const provider = providerOverride ?? prepared.provider;
      const taggedImagePayload =
        task.type === "image_generate" ? extractImageTaskPayload(task.requestPayload) : null;
      const isDecompose = taggedImagePayload?.operation === "decompose";
      const requestPayload = preserveExecutionSpec(
        task.requestPayload,
        isDecompose ? withoutLegacyLayerizeBilling(task.requestPayload) : task.requestPayload,
        refreshedSpecs.get(task.id),
      );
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
          priority: 0,
          requestPayload,
          provider,
          providerModel: task.providerModel,
          idempotencyKey,
          executionEngine,
          workflowInstanceId: executionEngine === "cloudflare_workflow" ? taskId : null,
          executionPhase: executionEngine === "cloudflare_workflow" ? "dispatching" : null,
        })
        .returning();

      await pinTaskRoute(tx, taskId, original?.approvedMicroUsd ?? undefined);
      await reserveTaskChargeTx(
        tx,
        {
          userId: input.userId,
          taskId,
          amountMicroUsd: prepared.microUsdToReserve,
          type: isDecompose ? "decompose" : getLedgerTypeForTaskType(task.type),
          metadata: {
            ...(task.projectId ? { projectId: task.projectId } : {}),
            taskType: task.type,
            approvedMicroUsd: task.reservedMicroUsd,
            retryOf: task.id,
            provider,
            providerModel: task.providerModel,
          },
        },
        prepared,
      );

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
      policyVersion: getGenerationPromptPolicyVersion(),
    });
  }
  await Promise.all(insertedTasks.map((task) => dispatchGenerationTask(task)));
  return addQueueMetadata(insertedTasks);
}
