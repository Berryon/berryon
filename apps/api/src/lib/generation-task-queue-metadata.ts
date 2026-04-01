import { generationTaskSummarySchema } from "@repo/shared";
import { inArray, sql } from "drizzle-orm";
import { db } from "../db";
import { aiImages, type generationTasks } from "../db/schema";

const QUEUE_ETA_SECONDS_BY_TYPE = {
  image_generate: 45,
  video_generate: 180,
} satisfies Record<(typeof generationTasks.$inferSelect)["type"], number>;

export function toSummary(
  task: typeof generationTasks.$inferSelect,
  queueMetadata?: {
    queuePosition: number | null;
    etaSeconds: number | null;
  },
  resultUrl?: string | null,
) {
  return generationTaskSummarySchema.parse({
    id: task.id,
    projectId: task.projectId,
    userId: task.userId,
    type: task.type,
    status: task.status,
    priority: task.priority,
    requestPayload: task.requestPayload,
    provider: task.provider,
    providerModel: task.providerModel,
    providerTaskId: task.providerTaskId,
    creditsReserved: task.creditsReserved,
    creditsReservationStatus: task.creditsReservationStatus,
    errorCode: task.errorCode,
    errorMessage: task.errorMessage,
    attemptCount: task.attemptCount,
    queuePosition: queueMetadata?.queuePosition ?? null,
    etaSeconds: queueMetadata?.etaSeconds ?? null,
    resultImageId: task.resultImageId,
    resultImageIds: task.resultImageIds ?? null,
    resultVideoId: task.resultVideoId,
    resultUrl: resultUrl ?? null,
    resultUrls: task.resultUrls ?? null,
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

  const queuedTasks = tasks.filter((task) => task.status === "queued");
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
          row_number() OVER (ORDER BY priority ASC, created_at ASC, id ASC) - 1 AS queue_position,
          COALESCE(
            SUM(
              CASE
                WHEN type = 'image_generate' THEN ${QUEUE_ETA_SECONDS_BY_TYPE.image_generate}
                WHEN type = 'video_generate' THEN ${QUEUE_ETA_SECONDS_BY_TYPE.video_generate}
                ELSE 0
              END
            ) OVER (
              ORDER BY priority ASC, created_at ASC, id ASC
              ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
            ),
            0
          ) AS eta_seconds
        FROM "generation_tasks"
        WHERE status = 'queued'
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

  // Look up result image/video URLs for completed tasks
  const resultAssetIds = tasks
    .map((task) => task.resultImageId ?? task.resultVideoId)
    .filter((id): id is string => id !== null);

  const resultUrlById = new Map<string, string>();

  if (resultAssetIds.length > 0) {
    const assets = await db
      .select({ id: aiImages.id, r2Url: aiImages.r2Url })
      .from(aiImages)
      .where(inArray(aiImages.id, resultAssetIds));

    for (const asset of assets) {
      resultUrlById.set(asset.id, asset.r2Url);
    }
  }

  return tasks.map((task) => {
    const assetId = task.resultImageId ?? task.resultVideoId;
    const resultUrl = assetId ? (resultUrlById.get(assetId) ?? null) : null;

    if (task.status !== "queued") {
      return toSummary(task, undefined, resultUrl);
    }

    const queueMetadata = queueMetadataById.get(task.id);
    return toSummary(
      task,
      {
        queuePosition: queueMetadata?.queuePosition ?? 0,
        etaSeconds: queueMetadata?.etaSeconds ?? 0,
      },
      resultUrl,
    );
  });
}
