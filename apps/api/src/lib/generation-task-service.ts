import { randomUUID } from "node:crypto";
import type { GenerationExecutionSpec } from "@repo/generation-core";
import type {
  AngleImage,
  DecomposeImageRequest,
  DecomposeImageTaskPayload,
  EditVideo,
  GenerateVideoTaskRequest,
  GenerationTaskMetadata,
  InpaintImage,
} from "@repo/shared";
import {
  getActivePricingTariffs,
  isCatalogVideoModelId,
  MUSE_VIDEO_2_MODEL_ID,
} from "@repo/shared";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { agentEvents, generationDispatchOutbox, generationTasks, projects } from "../db/schema";
import { getByokOverridesForUser } from "./byok-store";
import { getValidatedCatalogVideoModel, pinCatalogVideoRequest } from "./catalog-video-model";
import { usesDesignEvalFault } from "./design-eval-fault";
import { pinTaskRoute } from "./desktop-ai-routing";
import { DesktopCloudError, desktopClient } from "./desktop-cloud-client";
import { desktopRoute, isDesktopCloud, withDesktopRoute } from "./desktop-cloud-session";
import { escalateChildSafetyBlock } from "./generation-content-escalation";
import {
  constrainGenerationExecutionEngineToMigratedCapabilities,
  getGenerationExecutionEngine,
  getMigratedWorkflowProvider,
  getWorkflowCapabilityProvider,
} from "./generation-execution-engine";
import {
  attachGenerationExecutionSpec,
  compileGenerationExecutionSpec,
  withoutEmbeddedExecutionSpec,
} from "./generation-execution-spec";
import { getGenerationMediaReferences, videoMediaInputs } from "./generation-input-staging";
import { assertSubmissionMediaModerated } from "./generation-media-moderation";
import { getGenerationPromptPolicyVersion } from "./generation-prompt-policy";
import { assertProviderRequest } from "./generation-provider-validation";
import { dispatchGenerationTask } from "./generation-runtime-dispatch";
import { finalizeGenerationTaskFailure } from "./generation-task-finalization";
import {
  assertKlingLongImageReferenceFiles,
  assertKlingLongImageRequest,
  isKlingLongImageModel,
} from "./kling-long-image-references";
import { assertMediaResourceAccess } from "./media-resource-access";
import { isMutableMuseImage, prepareMuseAssets } from "./muse-reference-assets";
import { prepareMuseReferenceVideos } from "./muse-reference-videos";
import { rateTableVersion, refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
import { evaluateTaskReferenceImages } from "./reference-image-preparation";
import { recordSecurityEvent } from "./security-audit";
import { pinToolClip } from "./video-tools";

export { cancelGenerationTasks } from "./generation-task-cancellation";

import {
  assertIdempotentReplayMatches,
  getValidatedGenerationIdempotencyKey,
  isUniqueViolation,
} from "./generation-task-idempotency";
import { buildGenerationTaskMetric } from "./generation-task-metrics";
import {
  buildRequestPayload,
  type ExpandImageTaskRequest,
  type GenerateImageTaskRequest,
  getDbTaskType,
  getLedgerTypeForSubmission,
  getProviderModel,
  getTaskQuote,
  type RemoveBackgroundTaskRequest,
  type UpscaleImageTaskRequest,
  type VectorizeImageTaskRequest,
  verifiedAngleSize,
} from "./generation-task-pricing";
import { addQueueMetadata, toSummary } from "./generation-task-queue-metadata";
import {
  assertCanExecuteGenerationTaskProvider,
  assertGenerationPromptAllowed,
  assertGenerationPromptModerated,
  assertGenerationSubmissionRateAndActiveLimitTx,
  assertImageGenerationParameters,
  assertMidjourneyPromptLength,
  assertModelNotRetired,
  assertProjectAccessTx,
  assertVideoGenerationParameters,
  BACKEND_ACTIVE_TASK_LIMIT,
  createActiveGenerationLimitError,
  GenerationTaskSubmissionError,
  lockUserForGenerationTx,
  reserveTaskChargeTx,
} from "./generation-task-service-helpers";
import {
  getGenerationTaskProvider,
  type ProviderAvailabilityService,
} from "./image-provider-routing";
import { appLogger } from "./logger";
import { runWithUserMediaByok } from "./media-byok-context";
import { isSelfHostMode } from "./self-host-mode";

export { retryGenerationTasks } from "./generation-task-retry-service";
export {
  BACKEND_ACTIVE_TASK_LIMIT,
  GenerationTaskSubmissionError,
} from "./generation-task-service-helpers";

type SubmitTaskCommon<T extends string, Request> = {
  type: T;
  userId: string;
  projectId: string | null;
  aiService: ProviderAvailabilityService;
  request: Request;
  metadata?: GenerationTaskMetadata;
  source?: "ui" | "agent" | "marketing_tool";
};
type SubmitGenerationTaskInput =
  | SubmitTaskCommon<"image_inpaint", InpaintImage>
  | SubmitTaskCommon<"image_generate", GenerateImageTaskRequest>
  | SubmitTaskCommon<"video_edit", EditVideo>
  | SubmitTaskCommon<"video_generate", GenerateVideoTaskRequest>
  | SubmitTaskCommon<"image_upscale", UpscaleImageTaskRequest>
  | SubmitTaskCommon<"image_background_remove", RemoveBackgroundTaskRequest>
  | SubmitTaskCommon<"image_vectorize", VectorizeImageTaskRequest>
  | SubmitTaskCommon<"image_angle", AngleImage>
  | SubmitTaskCommon<"image_expand", ExpandImageTaskRequest>
  | SubmitTaskCommon<"image_decompose", DecomposeImageRequest | DecomposeImageTaskPayload>;

type SubmitGenerationTaskOptions = {
  /** Price the caller showed and the user approved, in micro-USD. Agent slots require an exact match. */
  approvedMicroUsd?: number;
  approvalIsCap?: boolean;
  beforeReserve?: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<void>;
  taskId?: string;
  idempotencyKey?: string;
  privateAvatarRequestHash?: string;
  // Text a person typed that the request was derived from (Agent turns). Held to the same rules.
  intentText?: string;
};
function getWorkflowMediaInputs(input: SubmitGenerationTaskInput): readonly string[] | undefined {
  if (input.type === "image_generate") return input.request.referenceImages;
  if (input.type === "image_inpaint") {
    return [
      input.request.imageData,
      input.request.maskData,
      ...(input.request.referenceImages ?? []),
    ];
  }

  if (input.type === "video_generate") {
    return videoMediaInputs(input.request);
  }

  if (input.type === "video_edit") {
    return [input.request.videoUrl, ...(input.request.referenceImages ?? [])];
  }

  if (
    input.type === "image_upscale" ||
    input.type === "image_background_remove" ||
    input.type === "image_vectorize" ||
    input.type === "image_angle" ||
    input.type === "image_expand"
  ) {
    return [input.request.imageData];
  }

  return [input.request.imageUrl];
}

async function toSubmissionResponse(task: typeof generationTasks.$inferSelect, replayed: boolean) {
  await recordSecurityEvent({
    event: "generation_admitted",
    outcome: "allowed",
    taskId: task.id,
    userId: task.userId,
    source: task.source,
    model: task.providerModel,
    reason: replayed ? "IDEMPOTENT_REPLAY" : null,
    policyVersion: getGenerationPromptPolicyVersion(),
  });
  const [summary] = await addQueueMetadata([task]);
  appLogger.info(
    buildGenerationTaskMetric("generation_task_submitted", {
      taskId: task.id,
      userId: task.userId,
      projectId: task.projectId,
      source: task.source,
      status: task.status,
      provider: task.provider,
      providerModel: task.providerModel,
      reservedMicroUsd: task.reservedMicroUsd,
      executionEngine: task.executionEngine,
      replayed,
    }),
    replayed ? "generation task submission replayed" : "generation task submitted",
  );
  return summary;
}

async function toSubmissionResponseAndDispatch(
  task: typeof generationTasks.$inferSelect,
  replayed: boolean,
) {
  const summary = await toSubmissionResponse(task, replayed);
  if (task.status === "queued") await dispatchGenerationTask(task);
  return summary;
}

async function findGenerationTaskByKey(userId: string, idempotencyKey: string | null) {
  if (!idempotencyKey) return null;
  const [task] = await db
    .select()
    .from(generationTasks)
    .where(
      and(eq(generationTasks.userId, userId), eq(generationTasks.idempotencyKey, idempotencyKey)),
    );
  return task ?? null;
}

export async function replayPrivateAvatarTask(input: {
  userId: string;
  idempotencyKey?: string;
  privateAvatarRequestHash: string;
  providerModel: string;
}) {
  const key = getValidatedGenerationIdempotencyKey(
    input.idempotencyKey,
    getGenerationExecutionEngine(input.userId),
  );
  const existing = await findGenerationTaskByKey(input.userId, key);
  if (!existing) return null;
  assertIdempotentReplayMatches(existing, {
    projectId: null,
    source: "marketing_tool",
    type: "video_generate",
    providerModel: input.providerModel,
    privateAvatarRequestHash: input.privateAvatarRequestHash,
  });
  assertGenerationPromptAllowed(existing.requestPayload);
  await assertGenerationPromptModerated(existing.requestPayload);
  return toSubmissionResponseAndDispatch(existing, true);
}

export async function submitGenerationTask(
  input: SubmitGenerationTaskInput,
  options?: SubmitGenerationTaskOptions,
) {
  try {
    return await withDesktopRoute(desktopRoute(), () =>
      submitGenerationTaskInternal(input, options),
    );
  } catch (error) {
    if (error instanceof DesktopCloudError)
      throw new GenerationTaskSubmissionError(error.message, error.status, error.code);
    const rejected = error instanceof GenerationTaskSubmissionError && error.status < 500;
    const reason =
      error instanceof GenerationTaskSubmissionError
        ? (error.auditReason ?? error.code)
        : "INTERNAL_ERROR";
    await recordSecurityEvent({
      event: rejected ? "generation_rejected" : "generation_failed",
      outcome: rejected ? "rejected" : "error",
      userId: input.userId,
      source: input.source ?? "ui",
      model: getProviderModel(input),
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

async function submitGenerationTaskInternal(
  input: SubmitGenerationTaskInput,
  options?: SubmitGenerationTaskOptions,
) {
  const cloud = isDesktopCloud();
  assertGenerationPromptAllowed(input.request);
  const replayIdempotencyKey = getValidatedGenerationIdempotencyKey(
    options?.idempotencyKey,
    "legacy_worker",
  );
  const existingReplay = await findGenerationTaskByKey(input.userId, replayIdempotencyKey);
  const providerModel = getProviderModel(input);
  if (!existingReplay) assertModelNotRetired(providerModel);
  if (input.type === "image_generate" && !existingReplay) {
    assertKlingLongImageRequest(input.request);
    assertImageGenerationParameters(input.request);
    assertMidjourneyPromptLength(input.request);
  }
  if (!cloud && input.type === "video_generate" && !existingReplay) {
    await refreshPricingTariffsIfStale();
    assertVideoGenerationParameters(input.request, getActivePricingTariffs());
  }
  const prepareMuse =
    input.type === "video_generate" && input.request.model === MUSE_VIDEO_2_MODEL_ID;
  // Both moderation layers run in the same wave: the request pays the slower call (~3.5s), not the
  // sum of the two. Reference images are only checked when the submission actually carries any.
  await Promise.all([
    assertGenerationPromptModerated(
      existingReplay?.requestPayload ?? input.request,
      options?.intentText,
    ),
    prepareMuse
      ? undefined
      : assertSubmissionMediaModerated({
          userId: input.userId,
          taskType: input.type,
          requestPayload: buildRequestPayload(input),
        }),
  ]);
  if (
    input.type === "video_generate" &&
    existingReplay &&
    !isCatalogVideoModelId(input.request.model)
  ) {
    assertVideoGenerationParameters(input.request, undefined, { skipPauseCheck: true });
  }
  const ledgerType = getLedgerTypeForSubmission(input.type);
  const dbTaskType = getDbTaskType(input.type);
  const taskId = options?.taskId ?? randomUUID();
  const fault = usesDesignEvalFault(input.userId);
  const desiredExecutionEngine = getGenerationExecutionEngine(input.userId);
  const source = input.source ?? "ui";
  const replayIdentity = {
    projectId: input.projectId,
    source,
    type: dbTaskType,
    providerModel,
    privateAvatarRequestHash: options?.privateAvatarRequestHash,
  };

  if (existingReplay) {
    assertGenerationPromptAllowed(existingReplay.requestPayload);
    assertIdempotentReplayMatches(existingReplay, replayIdentity);
    return toSubmissionResponseAndDispatch(existingReplay, true);
  }

  if (
    !isSelfHostMode() &&
    providerModel === "bria-ad-delayer" &&
    desiredExecutionEngine !== "cloudflare_workflow"
  ) {
    throw new GenerationTaskSubmissionError(
      "Bria AD Delayer requires the Workflow generation runtime",
      503,
      "MODEL_PROVIDER_UNAVAILABLE",
    );
  }

  if (cloud) {
    desktopClient();
    if (source !== "agent" && options?.approvedMicroUsd === undefined)
      throw new GenerationTaskSubmissionError(
        "Review the price before submitting",
        409,
        "PRICE_CHANGED",
      );
  }
  const [userByok] = await Promise.all([
    cloud ? undefined : getByokOverridesForUser(input.userId),
    assertMediaResourceAccess(input.userId, getGenerationMediaReferences(input)),
  ]);
  if (
    input.type === "image_generate" &&
    !existingReplay &&
    isKlingLongImageModel(input.request.model)
  ) {
    await assertKlingLongImageReferenceFiles(input.request.referenceImages ?? []);
  }
  const pinnedClip =
    !cloud && input.type === "video_edit" && "tool" in input.request
      ? await pinToolClip(input.userId, input.request)
      : undefined;
  let preparedInputUrls = cloud ? [] : await evaluateTaskReferenceImages(input);
  let museRequest: GenerateVideoTaskRequest | undefined;
  if (!cloud && prepareMuse && input.type === "video_generate") {
    museRequest = await prepareMuseAssets(input.userId, input.request);
    preparedInputUrls = preparedInputUrls.filter((url) => !isMutableMuseImage(url));
    await assertSubmissionMediaModerated({
      userId: input.userId,
      taskType: input.type,
      requestPayload: buildRequestPayload({ ...input, request: museRequest }),
    });
    if (input.request.referenceVideos?.length) {
      const verified = await prepareMuseReferenceVideos(
        input.userId,
        input.request.referenceVideos,
      );
      museRequest = { ...museRequest, ...verified };
      input = {
        ...input,
        request: { ...input.request, referenceVideoSeconds: verified.referenceVideoSeconds },
      };
    }
  }
  const effectiveMetadata =
    preparedInputUrls.length > 0 ? { ...input.metadata, preparedInputUrls } : input.metadata;
  if (!cloud || options?.approvedMicroUsd === undefined) await refreshPricingTariffsIfStale();
  const tariffs = getActivePricingTariffs();
  const nowMs = Date.now();
  const pricingVersion = rateTableVersion(nowMs);
  if (!cloud && input.type === "video_generate" && isCatalogVideoModelId(input.request.model)) {
    assertVideoGenerationParameters(input.request, tariffs);
    const catalogEntry = getValidatedCatalogVideoModel(input.request.model, tariffs);
    if (!catalogEntry) {
      throw new GenerationTaskSubmissionError(
        "This model is temporarily unavailable.",
        503,
        "MODEL_PROVIDER_UNAVAILABLE",
      );
    }
    input = {
      ...input,
      request: pinCatalogVideoRequest(catalogEntry, withoutEmbeddedExecutionSpec(input.request)),
    };
  }
  if (input.type === "image_angle") {
    const request = {
      ...input.request,
      outputSize: await verifiedAngleSize(input.request.imageData),
    };
    input = { ...input, request };
  }
  const quote =
    cloud && options?.approvedMicroUsd !== undefined
      ? null
      : await getTaskQuote(museRequest ? { type: "video_generate", request: museRequest } : input, {
          nowMs,
          tariffs,
        });
  const initialMediaInputs = getWorkflowMediaInputs(input);
  const capabilityProvider =
    desiredExecutionEngine === "cloudflare_workflow"
      ? getWorkflowCapabilityProvider({
          taskType: input.type,
          providerModel,
          mediaInputCount: initialMediaInputs?.length ?? 0,
          tariffs,
        })
      : null;
  const idempotencyKey = getValidatedGenerationIdempotencyKey(
    options?.idempotencyKey,
    capabilityProvider ? desiredExecutionEngine : "legacy_worker",
  );
  const routedProvider = cloud
    ? { provider: "desktop_cloud" as const }
    : await runWithUserMediaByok(userByok, async () => {
        const routed = getGenerationTaskProvider({
          taskType: input.type,
          providerModel,
          request: input.type === "image_generate" ? input.request : undefined,
        });
        assertCanExecuteGenerationTaskProvider(input.aiService, {
          provider: capabilityProvider ?? routed.provider,
          registeredProvider: routed.registeredProvider,
          taskType: input.type,
          providerModel,
        });
        assertProviderRequest(input, capabilityProvider ?? routed.provider, { tariffs });
        return routed;
      });

  const preparedInput =
    effectiveMetadata === input.metadata ? input : { ...input, metadata: effectiveMetadata };

  const workflowMediaInputs = getWorkflowMediaInputs(preparedInput);
  const executionEngine = constrainGenerationExecutionEngineToMigratedCapabilities({
    engine: desiredExecutionEngine,
    taskType: preparedInput.type,
    providerModel,
    referenceImages:
      preparedInput.type === "image_generate" ? preparedInput.request.referenceImages : undefined,
    mediaInputs: workflowMediaInputs,
    tariffs,
  });
  if (
    desiredExecutionEngine === "cloudflare_workflow" &&
    executionEngine !== desiredExecutionEngine
  ) {
    throw new GenerationTaskSubmissionError(
      "Generation input is not supported by Workflow",
      400,
      "GENERATION_INPUT_STAGING_FAILED",
    );
  }
  if (!cloud && input.metadata?.deliverable && executionEngine !== "cloudflare_workflow") {
    throw new GenerationTaskSubmissionError(
      "Deliverable materialization requires Workflow",
      409,
      "WORKFLOW_REQUIRED",
    );
  }
  const migratedProvider = getMigratedWorkflowProvider({
    taskType: preparedInput.type,
    providerModel,
    referenceImages:
      preparedInput.type === "image_generate" ? preparedInput.request.referenceImages : undefined,
    mediaInputs: workflowMediaInputs,
    tariffs,
  });
  const provider =
    executionEngine === "cloudflare_workflow" && migratedProvider
      ? migratedProvider
      : routedProvider.provider;
  const baseRequestPayload = buildRequestPayload(preparedInput, {
    needsInputPreparation: preparedInputUrls.length > 0,
  });
  let executionSpec: GenerationExecutionSpec | null = null;
  if (
    executionEngine === "cloudflare_workflow" ||
    pinnedClip ||
    museRequest ||
    (!cloud &&
      preparedInput.type === "video_generate" &&
      isCatalogVideoModelId(preparedInput.request.model))
  ) {
    try {
      const compiled =
        museRequest && preparedInput.type === "video_generate"
          ? { ...preparedInput, request: museRequest }
          : pinnedClip && preparedInput.type === "video_edit"
            ? { ...preparedInput, request: { ...preparedInput.request, videoUrl: pinnedClip } }
            : preparedInput;
      executionSpec =
        provider === "desktop_cloud"
          ? null
          : compileGenerationExecutionSpec(compiled, provider, { tariffs });
    } catch (error) {
      throw new GenerationTaskSubmissionError(
        error instanceof Error ? error.message : "Invalid provider request",
        400,
        "GENERATION_INPUT_STAGING_FAILED",
      );
    }
  }
  let replayed = false;
  const createTask = () =>
    db.transaction(async (tx) => {
      await lockUserForGenerationTx(tx, input.userId);
      if (idempotencyKey) {
        const [existing] = await tx
          .select()
          .from(generationTasks)
          .where(
            and(
              eq(generationTasks.userId, input.userId),
              eq(generationTasks.idempotencyKey, idempotencyKey),
            ),
          );
        if (existing) {
          assertGenerationPromptAllowed(existing.requestPayload);
          assertIdempotentReplayMatches(existing, replayIdentity);
          replayed = true;
          return existing;
        }
      }

      const activeTaskCount = await assertGenerationSubmissionRateAndActiveLimitTx(
        tx,
        input.userId,
      );

      if (input.projectId) {
        await assertProjectAccessTx(tx, {
          projectId: input.projectId,
          userId: input.userId,
        });
      }

      const activeTaskLimit = BACKEND_ACTIVE_TASK_LIMIT;

      if (activeTaskCount >= activeTaskLimit) {
        throw createActiveGenerationLimitError({
          limit: activeTaskLimit,
          activeCount: activeTaskCount,
        });
      }

      const microUsdToReserve = quote?.microUsd ?? 0;
      const quoteDetails = {
        microUsd: microUsdToReserve,
        ...(museRequest?.referenceVideos?.length && {
          referenceVideoSeconds: museRequest.referenceVideoSeconds,
        }),
      };
      if (
        (source === "marketing_tool" ||
          (source === "ui" && (prepareMuse || pinnedClip || input.type === "image_angle"))) &&
        !isSelfHostMode() &&
        microUsdToReserve > 0 &&
        options?.approvedMicroUsd === undefined
      ) {
        throw new GenerationTaskSubmissionError(
          "Refresh the page to review the current price before submitting.",
          409,
          "QUOTE_CHANGED",
          quoteDetails,
        );
      }
      if (
        !isSelfHostMode() &&
        options?.approvedMicroUsd !== undefined &&
        (options.approvalIsCap
          ? microUsdToReserve > options.approvedMicroUsd
          : microUsdToReserve !== options.approvedMicroUsd)
      ) {
        if (!options.approvalIsCap && !pinnedClip)
          throw new GenerationTaskSubmissionError("Slot price changed", 409, "QUOTE_CHANGED");
        throw new GenerationTaskSubmissionError(
          "Price changed. Please confirm again.",
          409,
          "QUOTE_CHANGED",
          quoteDetails,
        );
      }
      await options?.beforeReserve?.(tx);
      const persistedRequestPayload = attachGenerationExecutionSpec(
        baseRequestPayload,
        executionSpec,
      );

      if (options?.privateAvatarRequestHash) {
        persistedRequestPayload.privateAvatarRequestHash = options.privateAvatarRequestHash;
      }
      await tx.insert(generationTasks).values({
        id: taskId,
        projectId: input.projectId,
        userId: input.userId,
        type: dbTaskType,
        source,
        // The local cassette owns this claim. No worker or outbox can race it.
        status: fault ? "running" : "queued",
        ...(fault ? { attemptCount: 1, startedAt: new Date(), heartbeatAt: new Date() } : {}),
        priority: 0,
        requestPayload: persistedRequestPayload as Record<string, unknown>,
        provider,
        providerModel,
        idempotencyKey,
        executionEngine,
        workflowInstanceId: executionEngine === "cloudflare_workflow" ? taskId : null,
        executionPhase: executionEngine === "cloudflare_workflow" ? "dispatching" : null,
      });

      await pinTaskRoute(tx, taskId, options?.approvedMicroUsd ?? quote?.microUsd);
      await reserveTaskChargeTx(
        tx,
        {
          userId: input.userId,
          taskId,
          amountMicroUsd: microUsdToReserve,
          type: ledgerType,
          metadata: {
            ...(input.projectId ? { projectId: input.projectId } : {}),
            taskType: input.type,
            ...(options?.approvedMicroUsd !== undefined
              ? { approvedMicroUsd: options.approvedMicroUsd }
              : {}),
            provider,
            providerModel,
          },
        },
        { pricingVersion, quote },
      );

      if (!fault && executionEngine === "cloudflare_workflow") {
        await tx.insert(generationDispatchOutbox).values({
          taskId,
          workflowInstanceId: taskId,
        });
      }

      const [taskRecord] = await tx
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, taskId));

      if (fault) {
        await finalizeGenerationTaskFailure(
          taskRecord,
          {
            errorCode: "DESIGN_EVAL_PROVIDER_FAILURE",
            errorMessage: "The local eval provider failed this generation.",
            durationMs: 0,
          },
          tx,
        );
      }
      // Return the admitted claim. Terminal status is read independently.
      return taskRecord;
    });

  let task: typeof generationTasks.$inferSelect;
  try {
    task = await createTask();
  } catch (error) {
    if (!idempotencyKey || !isUniqueViolation(error)) throw error;
    const existing = await findGenerationTaskByKey(input.userId, idempotencyKey);
    if (!existing) throw error;
    assertGenerationPromptAllowed(existing.requestPayload);
    assertIdempotentReplayMatches(existing, replayIdentity);
    task = existing;
    replayed = true;
  }

  // A concurrent idempotent insert can return a stored payload different from the incoming one.
  if (replayed) await assertGenerationPromptModerated(task.requestPayload);
  return toSubmissionResponseAndDispatch(task, replayed);
}

export async function getGenerationTaskStatuses(input: {
  userId: string;
  taskIds: string[];
  includeQueueMetadata?: boolean;
}) {
  const tasks = await db
    .select()
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, input.userId),
        inArray(generationTasks.id, input.taskIds),
        isNull(generationTasks.deletedAt),
      ),
    )
    .orderBy(
      asc(generationTasks.priority),
      asc(generationTasks.createdAt),
      asc(generationTasks.id),
    );

  if (input.includeQueueMetadata === false) {
    return tasks.map((task) => toSummary(task));
  }

  return addQueueMetadata(tasks);
}

const decompositionOrigin = sql`${generationTasks.requestPayload} #> '{metadata,agent}'`;
const originalDecompositionKey = sql`'agent:' || ((${decompositionOrigin})->>'runId') || ':' || ((${decompositionOrigin})->>'toolCallId')`;

function agentDecomposition() {
  return and(
    sql`${generationTasks.source} = 'agent'`,
    eq(generationTasks.type, "image_generate"),
    sql`${generationTasks.requestPayload}->>'operation' = 'decompose'`,
    sql`(${decompositionOrigin})->>'toolName' = 'decompose_image'`,
  );
}

export function originalAgentDecomposition() {
  return and(
    agentDecomposition(),
    sql`${generationTasks.idempotencyKey} = ${originalDecompositionKey}`,
  );
}

function unappliedDecompositionRetry(projectId: string) {
  const guid = "[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}";
  // SUBSTRING yields NULL for a malformed key. UNION also terminates malformed cyclic histories.
  return sql`${generationTasks.idempotencyKey} like 'retry:%' and exists (
    with recursive lineage(key) as (
      select ${generationTasks.idempotencyKey}
      union
      select parent.idempotency_key from lineage
      join ${generationTasks} parent on parent.id = substring(lineage.key from ${`^retry:${guid}:(${guid})$`})::uuid
      where parent.id::text = split_part(lineage.key, ':', 3)
        and parent.project_id = ${generationTasks.projectId} and parent.user_id = ${generationTasks.userId}
        and parent.source = 'agent' and parent.type = 'image_generate' and parent.status in ('failed','cancelled')
        and parent.request_payload->>'operation' = 'decompose'
        and parent.request_payload #> '{metadata,agent}' = ${decompositionOrigin}
        and parent.request_payload->'payload' = ${generationTasks.requestPayload}->'payload'
    )
    select 1 from lineage where key = ${originalDecompositionKey}
  ) and not coalesce(jsonb_exists((
    select (${projects.canvasData} #> '{document,store,document:document,meta,appliedDecomposeTasks}')::jsonb
    from ${projects} where ${projects.id} = ${projectId}
  ), ${generationTasks.id}::text), false)`;
}

export async function browseGenerationTasks(input: {
  userId: string;
  projectId: string;
  size: number;
  cursor: string | null;
  orderBy?: "updatedAt" | "createdAt";
  directGenerationsOnly?: boolean;
  unappliedAgentDecompositions?: boolean;
}) {
  const orderColumn =
    input.unappliedAgentDecompositions || input.orderBy === "createdAt"
      ? generationTasks.createdAt
      : generationTasks.updatedAt;
  const conditions = [
    eq(generationTasks.userId, input.userId),
    eq(generationTasks.projectId, input.projectId),
    isNull(generationTasks.deletedAt),
  ];
  if (input.directGenerationsOnly) {
    conditions.push(eq(generationTasks.source, "ui"));
    conditions.push(inArray(generationTasks.type, ["image_generate", "video_generate"]));
    conditions.push(
      sql`(${generationTasks.type} = 'video_generate' OR ${generationTasks.requestPayload}->>'operation' IS NULL OR ${generationTasks.requestPayload}->>'operation' = 'generate')`,
    );
  }

  if (input.unappliedAgentDecompositions) {
    const originalWithoutAck = sql`${generationTasks.idempotencyKey} = ${originalDecompositionKey} and not exists (
      select 1 from ${agentEvents}
      where ${agentEvents.projectId} = ${generationTasks.projectId}
        and ${agentEvents.userId} = ${generationTasks.userId}
        and ${agentEvents.runId}::text = (${decompositionOrigin})->>'runId'
        and ${agentEvents.type} = 'canvas_change'
        and ${agentEvents.payload}->>'action' in ('create','update')
        and ${agentEvents.payload}->>'taskId' = ${generationTasks.id}::text
        and ${agentEvents.payload}->>'toolCallId' = (${decompositionOrigin})->>'toolCallId'
    )`;
    conditions.push(
      inArray(generationTasks.status, ["queued", "awaiting_submission", "running", "succeeded"]),
      sql`(${agentDecomposition()}) and ((${originalWithoutAck}) or (${unappliedDecompositionRetry(input.projectId)}))`,
    );
  }

  if (input.cursor) {
    const separatorIndex = input.cursor.indexOf("|");
    if (separatorIndex > 0) {
      const cursorTimestamp = input.cursor.slice(0, separatorIndex);
      const cursorId = input.cursor.slice(separatorIndex + 1);
      conditions.push(
        sql`(${orderColumn}, ${generationTasks.id}) < (${cursorTimestamp}::timestamptz, ${cursorId}::uuid)`,
      );
    }
  }

  // Keep the database's microseconds in the cursor, including when rows share a JS millisecond.
  const rows = await db
    .select({
      task: generationTasks,
      cursorTime: sql<string>`to_char(${orderColumn} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(generationTasks)
    .where(and(...conditions))
    .orderBy(desc(orderColumn), desc(generationTasks.id))
    .limit(input.size + 1);

  const hasMore = rows.length > input.size;
  const page = hasMore ? rows.slice(0, input.size) : rows;
  const enriched = await addQueueMetadata(page.map(({ task }) => task));
  const last = page.at(-1);
  const nextCursor = hasMore && last ? `${last.cursorTime}|${last.task.id}` : null;

  return { tasks: enriched, nextCursor };
}

export async function deleteGenerationTasks(input: { userId: string; taskIds: string[] }) {
  if (input.taskIds.length === 0) {
    return [];
  }

  const now = new Date();
  const rows = await db
    .update(generationTasks)
    .set({
      deletedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(generationTasks.userId, input.userId),
        inArray(generationTasks.id, input.taskIds),
        inArray(generationTasks.status, ["succeeded", "failed", "cancelled"]),
        isNull(generationTasks.deletedAt),
      ),
    )
    .returning({ id: generationTasks.id });

  return rows.map((row) => row.id);
}
