import type { AgentTaskSummary } from "@repo/shared";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "../../db";
import { generationTasks } from "../../db/schema";

const RECENT_GENERATION_TASK_LIMIT = 10;

export async function loadRecentGenerationTaskSummaries(
  projectId: string,
  userId: string,
): Promise<AgentTaskSummary[]> {
  const rows = await db
    .select({
      id: generationTasks.id,
      type: generationTasks.type,
      status: generationTasks.status,
      source: generationTasks.source,
      requestPayload: generationTasks.requestPayload,
      providerModel: generationTasks.providerModel,
      results: generationTasks.results,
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

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    status: row.status,
    source: row.source,
    prompt: readTaskPrompt(row.requestPayload),
    model: row.providerModel,
    resultCount: row.results?.length ?? 0,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

function readTaskPrompt(value: unknown): string | undefined {
  const payload = toRecord(value);
  const nestedPayload = toRecord(payload.payload);
  return pickString(payload.prompt, nestedPayload.prompt);
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}
