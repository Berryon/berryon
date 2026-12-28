import type { AgentTaskSummary } from "@repo/shared";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../../db";
import { generationTasks } from "../../db/schema";
import { normalizeGenerationTaskResults } from "../../lib/generation-task-result-compat";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { withTaskChargeReceipts } from "../../lib/task-charge-receipt";

const RECENT_GENERATION_TASK_LIMIT = 10;

/** Resolve a previous task's input independently of its results and the model's suggested ID. */
export async function loadDecompositionSource(projectId: string, userId: string, taskId: string) {
  const [row] = await db
    .select({ request: generationTasks.requestPayload })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.id, taskId),
        eq(generationTasks.projectId, projectId),
        eq(generationTasks.userId, userId),
        inArray(generationTasks.status, ["queued", "running", "succeeded"]),
        isNull(generationTasks.deletedAt),
      ),
    );
  const tagged = toRecord(row?.request);
  if (tagged.operation !== "decompose") return;
  const url = pickString(toRecord(tagged.payload).imageUrl);
  if (!url) return;
  const origin = toRecord(toRecord(tagged.metadata).agent);
  return { url, shapeId: pickString(origin.sourceShapeId) };
}

export async function loadRecentGenerationTaskSummaries(
  projectId: string,
  userId: string,
  limit?: number,
): Promise<AgentTaskSummary[]> {
  return (await loadRecentGenerationTaskContext(projectId, userId, limit)).summaries;
}

export async function loadRecentGenerationTaskContext(
  projectId: string,
  userId: string,
  limit = RECENT_GENERATION_TASK_LIMIT,
) {
  const rows = await db
    .select({
      id: generationTasks.id,
      type: generationTasks.type,
      status: generationTasks.status,
      executionPhase: generationTasks.executionPhase,
      source: generationTasks.source,
      requestPayload: generationTasks.requestPayload,
      providerModel: generationTasks.providerModel,
      results: generationTasks.results,
      reservedMicroUsd: generationTasks.reservedMicroUsd,
      chargedMicroUsd: generationTasks.chargedMicroUsd,
      reservationStatus: generationTasks.reservationStatus,
      errorCode: generationTasks.errorCode,
      updatedAt: generationTasks.updatedAt,
    })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.projectId, projectId),
        eq(generationTasks.userId, userId),
        isNull(generationTasks.deletedAt),
      ),
    )
    .orderBy(desc(generationTasks.updatedAt), desc(generationTasks.id))
    .limit(limit);

  const tasks = withTaskChargeReceipts(rows);
  return {
    summaries: tasks.map((row) => ({
      id: row.id,
      type: toRecord(row.requestPayload).operation === "decompose" ? "image_decompose" : row.type,
      status: row.status,
      executionPhase: row.executionPhase ?? undefined,
      source: row.source,
      prompt: readTaskPrompt(row.requestPayload),
      artifactIntent: readTaskArtifactIntent(row.requestPayload),
      model: row.providerModel,
      errorCode: row.errorCode ?? undefined,
      chargeReceipt: isSelfHostMode() ? undefined : row.chargeReceipt,
      resultCount: row.results?.length ?? 0,
      updatedAt: row.updatedAt.toISOString(),
    })),
    recentGeneratedImages: rows
      .filter((row) => row.source === "agent" && row.status === "succeeded")
      .flatMap((row) =>
        (normalizeGenerationTaskResults(row.results) ?? []).flatMap((result, index) =>
          result.mediaType === "image"
            ? [
                {
                  id: `generation:${row.id}:${index + 1}`,
                  taskId: row.id,
                  url: result.url,
                  label:
                    result.layerMetadata?.name ??
                    readTaskArtifactIntent(row.requestPayload) ??
                    `Generated image ${index + 1}`,
                },
              ]
            : [],
        ),
      )
      .slice(0, 16),
  };
}

function readTaskPrompt(value: unknown): string | undefined {
  const payload = toRecord(value);
  const nestedPayload = toRecord(payload.payload);
  return pickString(payload.prompt, nestedPayload.prompt);
}

function readTaskArtifactIntent(value: unknown): string | undefined {
  const payload = toRecord(value);
  const metadata = toRecord(payload.metadata);
  const artifact = toRecord(metadata.agentArtifact);
  return pickString(artifact.intent);
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}
