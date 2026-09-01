import type { AgentTaskSummary } from "@repo/shared";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "../../db";
import { generationTasks } from "../../db/schema";

const RECENT_GENERATION_TASK_LIMIT = 10;

export async function loadRecentGenerationTaskSummaries(
  projectId: string,
  userId: string,
): Promise<AgentTaskSummary[]> {
  return (await loadRecentGenerationTaskContext(projectId, userId)).summaries;
}

export async function loadRecentGenerationTaskContext(projectId: string, userId: string) {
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
    .limit(RECENT_GENERATION_TASK_LIMIT);

  return {
    summaries: rows.map((row) => ({
      id: row.id,
      type: row.type,
      status: row.status,
      executionPhase: row.executionPhase ?? undefined,
      source: row.source,
      prompt: readTaskPrompt(row.requestPayload),
      artifactIntent: readTaskArtifactIntent(row.requestPayload),
      model: row.providerModel,
      errorCode: row.errorCode ?? undefined,
      resultCount: row.results?.length ?? 0,
      updatedAt: row.updatedAt.toISOString(),
    })),
    recentGeneratedImages: rows
      .filter((row) => row.source === "agent" && row.status === "succeeded")
      .flatMap((row) =>
        (row.results ?? []).flatMap((result, index) =>
          result.mediaType === "image"
            ? [
                {
                  id: `generation:${row.id}:${index + 1}`,
                  taskId: row.id,
                  url: result.url,
                  label:
                    readTaskArtifactIntent(row.requestPayload) ?? `Generated image ${index + 1}`,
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
