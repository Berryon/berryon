import { generationTaskSummarySchema, taskPayloadForDisplay } from "@repo/shared";
import { sql } from "drizzle-orm";
import { db } from "../db";
import type { generationTasks } from "../db/schema";
import { isDesktopMode } from "./desktop-security";
import { normalizeGenerationTaskResults } from "./generation-task-result-compat";
import { inputUploadPercent } from "./input-upload-progress";

const QUEUE_ETA_SECONDS_BY_TYPE = {
  image_generate: 45,
  video_generate: 180,
  video_edit: 180,
} satisfies Record<(typeof generationTasks.$inferSelect)["type"], number>;

export function toSummary(
  task: typeof generationTasks.$inferSelect,
  queueMetadata?: {
    queuePosition: number | null;
    etaSeconds: number | null;
  },
) {
  return generationTaskSummarySchema.parse({
    id: task.id,
    retryOfTaskId: task.idempotencyKey?.startsWith("retry:")
      ? (task.idempotencyKey.split(":")[2] ?? null)
      : null,
    projectId: task.projectId,
    userId: task.userId,
    type: task.type,
    source: task.source,
    status: task.status,
    priority: task.priority,
    requestPayload: taskPayloadForDisplay(task.requestPayload),
    provider: task.provider,
    providerModel: task.providerModel,
    providerTaskId: task.providerTaskId,
    providerRequestId: task.providerRequestId,
    reservedMicroUsd: task.reservedMicroUsd,
    chargedMicroUsd: task.chargedMicroUsd,
    reservationStatus: task.reservationStatus,
    errorCode: task.errorCode,
    // Diagnostic text can quote a provider; clients render errorCode with their own copy.
    errorMessage: null,
    attemptCount: task.attemptCount,
    executionEngine: task.executionEngine,
    executionPhase: task.executionPhase,
    ...(isDesktopMode() && { inputUploadPercent: inputUploadPercent(task) }),
    stateVersion: task.stateVersion,
    cancellationRequestedAt: task.cancellationRequestedAt?.toISOString() ?? null,
    queuePosition: queueMetadata?.queuePosition ?? null,
    etaSeconds: queueMetadata?.etaSeconds ?? null,
    results: normalizeGenerationTaskResults(task.results),
    startedAt: task.startedAt?.toISOString() ?? null,
    finishedAt: task.finishedAt?.toISOString() ?? null,
    heartbeatAt: task.heartbeatAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  });
}

export async function addQueueMetadata(tasks: Array<typeof generationTasks.$inferSelect>) {
  if (tasks.length === 0) {
    return [];
  }

  const queuedTasks = tasks.filter(
    (task) => task.status === "queued" && task.executionEngine === "legacy_worker",
  );
  const queuedTaskIds = queuedTasks.map((task) => task.id);
  const queueMetadataById = new Map<
    string,
    {
      queuePosition: number;
      etaSeconds: number;
    }
  >();

  if (queuedTaskIds.length > 0) {
    const metadataRows = (await db.execute(sql`
      WITH ordered_queue AS (
        SELECT
          id,
          row_number() OVER (
            ORDER BY priority ASC, COALESCE(next_attempt_at, created_at) ASC, created_at ASC, id ASC
          ) - 1 AS queue_position,
          GREATEST(
            0,
            EXTRACT(EPOCH FROM (COALESCE(next_attempt_at, NOW()) - NOW()))
          ) + COALESCE(
            SUM(
              CASE
                WHEN type = 'image_generate' THEN ${QUEUE_ETA_SECONDS_BY_TYPE.image_generate}
                WHEN type = 'video_generate' THEN ${QUEUE_ETA_SECONDS_BY_TYPE.video_generate}
                WHEN type = 'video_edit' THEN ${QUEUE_ETA_SECONDS_BY_TYPE.video_edit}
                ELSE 0
              END
            ) OVER (
              ORDER BY priority ASC, COALESCE(next_attempt_at, created_at) ASC, created_at ASC, id ASC
              ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
            ),
            0
          ) AS eta_seconds
        FROM "generation_tasks"
        WHERE status = 'queued'
          AND execution_engine = 'legacy_worker'
          AND deleted_at IS NULL
      )
      SELECT id, queue_position, eta_seconds
      FROM ordered_queue
      WHERE id IN (${sql.join(
        queuedTaskIds.map((id) => sql`${id}`),
        sql`, `,
      )})
    `)) as unknown as Array<{
      id: string;
      queue_position: number | string;
      eta_seconds: number | string;
    }>;

    for (const row of metadataRows) {
      queueMetadataById.set(row.id, {
        queuePosition: Number(row.queue_position),
        etaSeconds: Number(row.eta_seconds),
      });
    }
  }

  return tasks.map((task) => {
    if (task.status !== "queued" || task.executionEngine !== "legacy_worker") {
      return toSummary(task);
    }

    const queueMetadata = queueMetadataById.get(task.id);
    return toSummary(task, {
      queuePosition: queueMetadata?.queuePosition ?? 0,
      etaSeconds: queueMetadata?.etaSeconds ?? 0,
    });
  });
}
