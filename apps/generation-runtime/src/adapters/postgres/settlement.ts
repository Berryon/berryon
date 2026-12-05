import { decideTaskFinalization, splitCreditsAcrossOutputs } from "@repo/generation-core";
import { extractImageTaskPayload } from "@repo/shared";
import type postgres from "postgres";
import { createHyperdriveClient, type PostgresClient } from "../../outbox/repository";
import type {
  MaterializedArtifact,
  PreparedAttempt,
  WorkflowFailure,
  WorkflowOutcome,
  WorkflowSettlementPort,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import {
  GENERATION_RECOVERY_WINDOW_MS,
  getGenerationDeliveryDeadline,
  isRecoverableDeliveryTimeout,
} from "../../workflow/delivery-policy";
import { taskDeliverableRender } from "../media/materializer";
import { reconcileAgentOutcomeTx } from "./settlement-agent";
import { consumeReservationTx, refundReservationTx } from "./settlement-credits";
import { isAutomaticLayerize, settleLayerizeSuccessTx } from "./settlement-layerize";
import {
  mediaCdnUrl,
  parseImageArtifacts,
  parseVideoArtifacts,
  readImageLabels,
  readImageOperation,
  readVideoLabels,
  usageOperationForTask,
} from "./settlement-parsing";
import {
  lockSettlementTask,
  reconcileWorkflowFailureTx,
  settleDeliveryTimeoutTx,
  settlePreparedFailureTx,
} from "./settlement-preflight";
import { grantQualifiedReferralRewardsTx } from "./settlement-referrals";
import type {
  ImageArtifact,
  ImageLabels,
  PersistedMedia,
  SettlementAttemptRow,
  SettlementTaskRow,
  VideoArtifact,
  VideoLabels,
} from "./settlement-types";
import { createClientCloser } from "./store-queries";

type Transaction = postgres.TransactionSql;
type SettlementConfig = { mediaCdnBaseUrl: string };

export function reconcileWorkflowFailure(
  client: PostgresClient,
  input: WorkflowFailure,
): Promise<WorkflowOutcome> {
  return client.begin((tx) => reconcileWorkflowFailureTx(tx, input)) as Promise<WorkflowOutcome>;
}

async function lockSettlementRows(
  tx: Transaction,
  taskId: string,
  attemptId: string,
): Promise<{ task: SettlementTaskRow; attempt: SettlementAttemptRow }> {
  const task = await lockSettlementTask(tx, taskId);
  const [attempt] = await tx<SettlementAttemptRow[]>`
    SELECT
      id AS "attemptId",
      task_id AS "taskId",
      status,
      provider_request_id AS "providerRequestId",
      started_at AS "startedAt"
    FROM generation_attempts
    WHERE id = ${attemptId}
      AND task_id = ${taskId}
    FOR UPDATE
  `;
  if (!attempt) throw new Error("Workflow generation attempt was not found during settlement");
  return { task, attempt };
}
function terminalOutcome(
  taskId: string,
  attemptId: string,
  status: "succeeded" | "failed" | "cancelled",
  errorCode?: string | null,
): WorkflowOutcome {
  return { taskId, attemptId, status, ...(errorCode ? { errorCode } : {}) };
}

/**
 * Emits a transactional Postgres NOTIFY so the API server pushes generation completions
 * over SSE to connected browser tabs in <15ms (atomic with the settlement COMMIT).
 */
async function notifyGenerationRealtimeTx(
  tx: Transaction,
  projectId: string | null,
  taskId: string,
  status: "succeeded" | "failed" | "cancelled",
): Promise<void> {
  if (!projectId) return;
  const payload = JSON.stringify({
    kind: "generation_task",
    projectId,
    taskId,
    status,
  });
  await tx`SELECT pg_notify('berryon_realtime', ${payload})`;
}
async function persistMedia(
  tx: Transaction,
  task: SettlementTaskRow,
  artifact: ImageArtifact | VideoArtifact,
  r2Url: string,
  coverR2Url: string | null,
  creditsUsed: number,
  labels: ImageLabels | VideoLabels,
  sourceVideoId: string | null,
): Promise<PersistedMedia> {
  const inserted = await tx<PersistedMedia[]>`
    INSERT INTO ai_images (
      project_id, user_id, source, media_type, prompt, negative_prompt, model,
      aspect_ratio, resolution, image_size, source_video_id, r2_key, r2_url, cover_r2_url,
      width, height, file_size, mime_type, duration, credits_used, status
    )
    VALUES (
      ${task.projectId}, ${task.userId}, 'ai', ${artifact.mediaType}, ${labels.prompt},
      ${"negativePrompt" in labels ? labels.negativePrompt : null}, ${labels.model},
      ${labels.aspectRatio}, ${"resolution" in labels ? labels.resolution : null},
      ${"imageSize" in labels ? labels.imageSize : null},
      ${artifact.mediaType === "video" ? sourceVideoId : null}, ${artifact.r2Key}, ${r2Url},
      ${coverR2Url},
      ${artifact.width}, ${artifact.height}, ${artifact.fileSize}, ${artifact.mimeType},
      ${artifact.mediaType === "video" && artifact.duration !== null ? Math.round(artifact.duration) : null}, ${creditsUsed}, 'completed'
    )
    ON CONFLICT (r2_key) DO NOTHING
    RETURNING
      id,
      r2_key AS "r2Key",
      r2_url AS "r2Url",
      cover_r2_url AS "coverR2Url",
      media_type AS "mediaType",
      width,
      height,
      file_size AS "fileSize",
      mime_type AS "mimeType"
  `;
  if (inserted[0]) return inserted[0];
  const [existing] = await tx<PersistedMedia[]>`
    SELECT
      id,
      r2_key AS "r2Key",
      r2_url AS "r2Url",
      cover_r2_url AS "coverR2Url",
      media_type AS "mediaType",
      width,
      height,
      file_size AS "fileSize",
      mime_type AS "mimeType"
    FROM ai_images
    WHERE r2_key = ${artifact.r2Key}
    LIMIT 1
  `;
  if (
    !existing ||
    existing.mediaType !== artifact.mediaType ||
    existing.r2Url !== r2Url ||
    existing.width !== artifact.width ||
    existing.height !== artifact.height ||
    existing.fileSize !== artifact.fileSize ||
    existing.mimeType !== artifact.mimeType
  ) {
    throw new Error("existing generated asset does not match materialized artifact");
  }
  if (!existing.coverR2Url && coverR2Url) {
    const [updated] = await tx<PersistedMedia[]>`
      UPDATE ai_images SET cover_r2_url = ${coverR2Url} WHERE id = ${existing.id}
      RETURNING
        id,
        r2_key AS "r2Key",
        r2_url AS "r2Url",
        cover_r2_url AS "coverR2Url",
        media_type AS "mediaType",
        width,
        height,
        file_size AS "fileSize",
        mime_type AS "mimeType"
    `;
    if (updated) return updated;
  }
  return existing;
}
async function findSourceVideoId(
  tx: Transaction,
  task: SettlementTaskRow,
  sourceVideoUrl: string | null,
): Promise<string | null> {
  if (!task.projectId || !sourceVideoUrl) return null;
  const [source] = await tx<{ id: string }[]>`
    SELECT id
    FROM ai_images
    WHERE project_id = ${task.projectId}
      AND user_id = ${task.userId}
      AND media_type = 'video'
      AND r2_url = ${sourceVideoUrl}
    LIMIT 1
  `;
  return source?.id ?? null;
}
async function markAttemptSucceeded(tx: Transaction, attemptId: string): Promise<void> {
  await tx`
    UPDATE generation_attempts
    SET status = 'succeeded', recovery_pending = FALSE,
        error_code = NULL, error_message = NULL, finished_at = NOW(), updated_at = NOW()
    WHERE id = ${attemptId}
      AND status NOT IN ('succeeded', 'failed', 'cancelled')
  `;
}
async function recordSuccessUsage(
  tx: Transaction,
  task: SettlementTaskRow,
  attempt: SettlementAttemptRow,
  mediaId: string,
  creditsCharged = task.creditsReserved,
): Promise<void> {
  await tx`
    INSERT INTO ai_usage_history (
      user_id, project_id, image_id, operation, model, provider,
      credits_charged, duration_ms, success
    )
    VALUES (
      ${task.userId}, ${task.projectId}, ${mediaId}, ${usageOperationForTask(task)},
      ${task.providerModel}, ${task.provider}, ${creditsCharged},
      GREATEST(0, EXTRACT(EPOCH FROM (NOW() - COALESCE(${attempt.startedAt}, NOW()))) * 1000)::int,
      TRUE
    )
  `;
}
async function settleCancellationTx(
  tx: Transaction,
  task: SettlementTaskRow,
  attempt: SettlementAttemptRow,
  nextStateVersion: number,
): Promise<WorkflowOutcome> {
  const updated = await tx<{ id: string }[]>`
    UPDATE generation_tasks
    SET status = 'cancelled',
        execution_phase = NULL,
        state_version = ${nextStateVersion},
        finished_at = COALESCE(finished_at, NOW()),
        updated_at = NOW()
    WHERE id = ${task.taskId}
      AND status = 'running'
      AND state_version = ${task.stateVersion}
    RETURNING id
  `;
  if (updated.length !== 1) throw new Error("generation cancellation settlement lost its fence");
  await tx`
    UPDATE generation_attempts
    SET status = 'cancelled',
        recovery_pending = FALSE,
        finished_at = COALESCE(finished_at, NOW()),
        updated_at = NOW()
    WHERE id = ${attempt.attemptId}
      AND status NOT IN ('succeeded', 'failed', 'cancelled')
  `;
  await refundReservationTx(tx, task, "task_cancelled");
  await reconcileAgentOutcomeTx(tx, task, "cancelled", null);
  await notifyGenerationRealtimeTx(tx, task.projectId, task.taskId, "cancelled");
  return terminalOutcome(task.taskId, attempt.attemptId, "cancelled");
}
async function settleFailureTx(
  tx: Transaction,
  task: SettlementTaskRow,
  attempt: SettlementAttemptRow,
  nextStateVersion: number,
  errorCode: string,
  errorMessage: string,
): Promise<WorkflowOutcome> {
  const updated = await tx<{ id: string }[]>`
    UPDATE generation_tasks
    SET status = 'failed',
        execution_phase = NULL,
        state_version = ${nextStateVersion},
        provider_request_id = COALESCE(${attempt.providerRequestId}, provider_request_id),
        error_code = ${errorCode},
        error_message = ${errorMessage},
        finished_at = NOW(),
        updated_at = NOW()
    WHERE id = ${task.taskId}
      AND status = 'running'
      AND state_version = ${task.stateVersion}
    RETURNING id
  `;
  if (updated.length !== 1) throw new Error("generation failure settlement lost its fence");
  await tx`
    UPDATE generation_attempts
    SET status = 'failed',
        recovery_pending = FALSE,
        error_code = ${errorCode},
        error_message = ${errorMessage},
        finished_at = NOW(),
        updated_at = NOW()
    WHERE id = ${attempt.attemptId}
      AND status NOT IN ('succeeded', 'failed', 'cancelled')
  `;
  await refundReservationTx(tx, task, "task_failed");
  await tx`
    INSERT INTO ai_usage_history (
      user_id, project_id, operation, model, provider, credits_charged,
      duration_ms, success, error_code, error_message
    )
    VALUES (
      ${task.userId}, ${task.projectId}, ${usageOperationForTask(task)}, ${task.providerModel},
      ${task.provider}, 0,
      GREATEST(0, EXTRACT(EPOCH FROM (NOW() - COALESCE(${attempt.startedAt}, NOW()))) * 1000)::int,
      FALSE, ${errorCode}, ${errorMessage}
    )
  `;
  await reconcileAgentOutcomeTx(tx, task, "failed", errorMessage);
  await notifyGenerationRealtimeTx(tx, task.projectId, task.taskId, "failed");
  return {
    ...terminalOutcome(task.taskId, attempt.attemptId, "failed"),
    errorCode,
  };
}
export class PostgresWorkflowSettlement implements WorkflowSettlementPort {
  constructor(
    private readonly connectionString: string,
    private readonly config: SettlementConfig,
  ) {}
  async reconcileFailure(input: WorkflowFailure): Promise<WorkflowOutcome> {
    const client = createHyperdriveClient(this.connectionString);
    try {
      return await reconcileWorkflowFailure(client, input);
    } finally {
      await createClientCloser(client)();
    }
  }
  async timeout(taskId: string): Promise<WorkflowOutcome> {
    const client = createHyperdriveClient(this.connectionString);
    try {
      return await client.begin(async (tx) => {
        const outcome = await settleDeliveryTimeoutTx(tx, taskId, new Date());
        if (outcome) return outcome;
        const task = await lockSettlementTask(tx, taskId);
        if (
          task.status === "succeeded" ||
          task.status === "failed" ||
          task.status === "cancelled"
        ) {
          return {
            taskId,
            status: task.status,
            ...(task.errorCode ? { errorCode: task.errorCode } : {}),
          };
        }
        return { taskId, status: "recovery_pending" };
      });
    } finally {
      await createClientCloser(client)();
    }
  }
  async succeed(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
    artifacts: readonly MaterializedArtifact[];
  }): Promise<WorkflowOutcome> {
    const client = createHyperdriveClient(this.connectionString);
    try {
      return await client.begin(async (tx) => {
        const { task, attempt } = await lockSettlementRows(
          tx,
          input.task.taskId,
          input.attempt.attemptId,
        );
        const now = new Date();
        if (
          ["awaiting_submission", "queued", "running"].includes(task.status) &&
          getGenerationDeliveryDeadline(task.createdAt, task.type, task.providerModel).getTime() <=
            now.getTime()
        ) {
          const timeout = await settleDeliveryTimeoutTx(tx, task.taskId, now);
          if (timeout) return timeout;
        }
        const lateDelivery = isRecoverableDeliveryTimeout(task);
        if (lateDelivery && task.stateVersion !== input.task.stateVersion) {
          throw new Error("generation success settlement rejected: stale_state_version");
        }
        if (
          lateDelivery &&
          task.createdAt.getTime() + GENERATION_RECOVERY_WINDOW_MS <= now.getTime()
        ) {
          await tx`
            UPDATE generation_attempts SET recovery_pending = FALSE, updated_at = NOW()
            WHERE id = ${attempt.attemptId}
          `;
          return terminalOutcome(task.taskId, attempt.attemptId, "failed", task.errorCode);
        }
        if (lateDelivery && (attempt.status === "failed" || attempt.status === "cancelled")) {
          return terminalOutcome(task.taskId, attempt.attemptId, "failed");
        }
        if (task.deletedAt && task.status === "running") {
          return settleCancellationTx(tx, task, attempt, task.stateVersion + 1);
        }
        const decision = lateDelivery
          ? {
              kind: "apply" as const,
              status: "succeeded" as const,
              nextStateVersion: task.stateVersion + 1,
            }
          : decideTaskFinalization({
              task,
              expectedStateVersion: input.task.stateVersion,
              outcome: "succeeded",
            });
        if (decision.kind === "already_terminal") {
          return terminalOutcome(task.taskId, attempt.attemptId, decision.status, task.errorCode);
        }
        if (decision.kind === "rejected") {
          throw new Error(`generation success settlement rejected: ${decision.reason}`);
        }
        if (decision.status === "cancelled") {
          return settleCancellationTx(tx, task, attempt, decision.nextStateVersion);
        }
        if (task.type === "image_generate") {
          const labels = readImageLabels(task);
          const artifacts = parseImageArtifacts(
            input.artifacts,
            task.taskId,
            attempt.attemptId,
            readImageOperation(task),
            task.providerModel,
          );
          const render = taskDeliverableRender(task);
          if (
            render &&
            (artifacts.length !== 1 ||
              artifacts[0]?.mimeType !== "image/png" ||
              artifacts[0].width !== render.width ||
              artifacts[0].height !== render.height)
          )
            throw new Error("Composed result does not satisfy the approved export dimensions");
          const automaticLayerize = isAutomaticLayerize(task);
          let actualCredits = lateDelivery ? 0 : task.creditsReserved;
          if (automaticLayerize && !lateDelivery) {
            actualCredits = await settleLayerizeSuccessTx(tx, task, artifacts.length);
          }
          const creditSplit = splitCreditsAcrossOutputs(actualCredits, artifacts.length);
          const images: PersistedMedia[] = [];
          for (const [index, artifact] of artifacts.entries()) {
            images.push(
              await persistMedia(
                tx,
                task,
                artifact,
                mediaCdnUrl(this.config.mediaCdnBaseUrl, artifact.r2Key),
                null,
                creditSplit[index] ?? 0,
                labels,
                null,
              ),
            );
          }
          const exactLogo = extractImageTaskPayload(task.requestPayload).metadata?.exactLogo;
          const results = images.map((image, index) => ({
            ...(exactLogo
              ? {
                  compositionBaseUrl: mediaCdnUrl(
                    this.config.mediaCdnBaseUrl,
                    `generation-results/${task.taskId}/${attempt.attemptId}-logo/${index}`,
                  ),
                }
              : {}),
            mediaId: image.id,
            url: image.r2Url,
            coverUrl: image.r2Url,
            key: image.r2Key,
            mediaType: "image" as const,
            width: image.width,
            height: image.height,
            ...(artifacts[index]?.layerMetadata
              ? { layerMetadata: artifacts[index].layerMetadata }
              : {}),
          }));
          const updated = await tx<{ id: string }[]>`
            UPDATE generation_tasks
            SET status = 'succeeded', execution_phase = NULL,
                state_version = ${decision.nextStateVersion}, results = ${tx.json(results)},
                error_code = NULL, error_message = NULL,
                provider_request_id = COALESCE(${attempt.providerRequestId}, provider_request_id),
                finished_at = NOW(), updated_at = NOW()
            WHERE id = ${task.taskId} AND status = ${task.status}
              AND state_version = ${task.stateVersion}
              AND cancellation_requested_at IS NULL AND deleted_at IS NULL
            RETURNING id
          `;
          if (updated.length !== 1) throw new Error("generation success settlement lost its fence");
          await markAttemptSucceeded(tx, attempt.attemptId);
          if (!automaticLayerize && !lateDelivery) await consumeReservationTx(tx, task);
          await recordSuccessUsage(tx, task, attempt, images[0]?.id ?? "", actualCredits);
          if (!lateDelivery) await grantQualifiedReferralRewardsTx(tx, task.userId);
          await reconcileAgentOutcomeTx(tx, task, "succeeded", null);
          await notifyGenerationRealtimeTx(tx, task.projectId, task.taskId, "succeeded");
          return terminalOutcome(task.taskId, attempt.attemptId, "succeeded");
        }
        if (task.type === "video_edit" && !task.projectId)
          throw new Error(`Video edit task ${task.taskId} is missing projectId`);
        const labels = readVideoLabels(task);
        const [parsedArtifact] = parseVideoArtifacts(
          input.artifacts,
          task.taskId,
          attempt.attemptId,
        );
        if (!parsedArtifact) throw new Error("video settlement artifact is missing");
        const artifact: VideoArtifact = {
          ...parsedArtifact,
          duration: parsedArtifact.duration ?? labels.duration,
        };
        const sourceVideoId = await findSourceVideoId(tx, task, labels.sourceVideoUrl);
        const video = await persistMedia(
          tx,
          task,
          artifact,
          mediaCdnUrl(this.config.mediaCdnBaseUrl, artifact.r2Key),
          artifact.cover ? mediaCdnUrl(this.config.mediaCdnBaseUrl, artifact.cover.r2Key) : null,
          lateDelivery ? 0 : task.creditsReserved,
          labels,
          sourceVideoId,
        );
        const results = [
          {
            mediaId: video.id,
            url: video.r2Url,
            key: video.r2Key,
            mediaType: "video" as const,
            width: video.width,
            height: video.height,
            ...(video.coverR2Url ? { coverUrl: video.coverR2Url } : {}),
            ...(artifact.cover ? { coverKey: artifact.cover.r2Key } : {}),
          },
        ];
        const updated = await tx<{ id: string }[]>`
          UPDATE generation_tasks
          SET status = 'succeeded', execution_phase = NULL,
              state_version = ${decision.nextStateVersion}, results = ${tx.json(results)},
              error_code = NULL, error_message = NULL,
              provider_request_id = COALESCE(${attempt.providerRequestId}, provider_request_id),
              finished_at = NOW(), updated_at = NOW()
          WHERE id = ${task.taskId} AND status = ${task.status}
            AND state_version = ${task.stateVersion}
            AND cancellation_requested_at IS NULL AND deleted_at IS NULL
          RETURNING id
        `;
        if (updated.length !== 1) throw new Error("generation success settlement lost its fence");
        await markAttemptSucceeded(tx, attempt.attemptId);
        if (!lateDelivery) await consumeReservationTx(tx, task);
        await recordSuccessUsage(
          tx,
          task,
          attempt,
          video.id,
          lateDelivery ? 0 : task.creditsReserved,
        );
        if (!lateDelivery) await grantQualifiedReferralRewardsTx(tx, task.userId);
        await reconcileAgentOutcomeTx(tx, task, "succeeded", null);
        await notifyGenerationRealtimeTx(tx, task.projectId, task.taskId, "succeeded");
        return terminalOutcome(task.taskId, attempt.attemptId, "succeeded");
      });
    } finally {
      await createClientCloser(client)();
    }
  }
  async fail(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
    errorCode: string;
    errorMessage: string;
  }): Promise<WorkflowOutcome> {
    const client = createHyperdriveClient(this.connectionString);
    try {
      return await client.begin(async (tx) => {
        if (input.task.status === "queued") {
          return settlePreparedFailureTx(tx, {
            taskId: input.task.taskId,
            attemptId: input.attempt.attemptId,
            expectedStateVersion: input.task.stateVersion,
            errorCode: input.errorCode,
            errorMessage: input.errorMessage,
          });
        }
        const { task, attempt } = await lockSettlementRows(
          tx,
          input.task.taskId,
          input.attempt.attemptId,
        );
        if (isRecoverableDeliveryTimeout(task)) {
          if (task.stateVersion !== input.task.stateVersion) {
            throw new Error("generation failure settlement rejected: stale_state_version");
          }
          await tx`
            UPDATE generation_attempts
            SET status = 'failed', recovery_pending = FALSE,
                error_code = ${input.errorCode.slice(0, 120)},
                error_message = ${input.errorMessage.slice(0, 1_000)},
                finished_at = NOW(), updated_at = NOW()
            WHERE id = ${attempt.attemptId}
              AND status NOT IN ('succeeded', 'failed', 'cancelled')
          `;
          return terminalOutcome(task.taskId, attempt.attemptId, "failed", input.errorCode);
        }
        const decision = decideTaskFinalization({
          task,
          expectedStateVersion: input.task.stateVersion,
          outcome: "failed",
        });
        if (decision.kind === "already_terminal") {
          return terminalOutcome(task.taskId, attempt.attemptId, decision.status);
        }
        if (decision.kind === "rejected") {
          throw new Error(`generation failure settlement rejected: ${decision.reason}`);
        }
        if (decision.status === "cancelled") {
          return settleCancellationTx(tx, task, attempt, decision.nextStateVersion);
        }
        return settleFailureTx(
          tx,
          task,
          attempt,
          decision.nextStateVersion,
          input.errorCode.slice(0, 120),
          input.errorMessage.slice(0, 1_000),
        );
      });
    } finally {
      await createClientCloser(client)();
    }
  }
  async cancel(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
  }): Promise<WorkflowOutcome> {
    const client = createHyperdriveClient(this.connectionString);
    try {
      return await client.begin(async (tx) => {
        const { task, attempt } = await lockSettlementRows(
          tx,
          input.task.taskId,
          input.attempt.attemptId,
        );
        if (
          task.status === "succeeded" ||
          task.status === "failed" ||
          task.status === "cancelled"
        ) {
          return terminalOutcome(task.taskId, attempt.attemptId, task.status);
        }
        if (task.status !== "running" || !task.cancellationRequestedAt) {
          throw new Error(
            "generation cancellation settlement has no committed cancellation request",
          );
        }
        return settleCancellationTx(tx, task, attempt, task.stateVersion + 1);
      });
    } finally {
      await createClientCloser(client)();
    }
  }
}
