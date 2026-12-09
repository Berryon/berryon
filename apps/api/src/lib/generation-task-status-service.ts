import { generationTaskStatusUpdateSchema } from "@repo/shared";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db";
import { generationTasks } from "../db/schema";
import { normalizeGenerationTaskResults } from "./generation-task-result-compat";

export async function getGenerationTaskStatusUpdates(input: { userId: string; taskIds: string[] }) {
  const tasks = await db
    .select({
      id: generationTasks.id,
      projectId: generationTasks.projectId,
      userId: generationTasks.userId,
      type: generationTasks.type,
      source: generationTasks.source,
      status: generationTasks.status,
      priority: generationTasks.priority,
      provider: generationTasks.provider,
      providerModel: generationTasks.providerModel,
      providerTaskId: generationTasks.providerTaskId,
      providerRequestId: generationTasks.providerRequestId,
      reservedMicroUsd: generationTasks.reservedMicroUsd,
      chargedMicroUsd: generationTasks.chargedMicroUsd,
      reservationStatus: generationTasks.reservationStatus,
      errorCode: generationTasks.errorCode,
      attemptCount: generationTasks.attemptCount,
      executionEngine: generationTasks.executionEngine,
      executionPhase: generationTasks.executionPhase,
      stateVersion: generationTasks.stateVersion,
      results: generationTasks.results,
      startedAt: generationTasks.startedAt,
      finishedAt: generationTasks.finishedAt,
      heartbeatAt: generationTasks.heartbeatAt,
      createdAt: generationTasks.createdAt,
      updatedAt: generationTasks.updatedAt,
    })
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

  return tasks.map((task) =>
    generationTaskStatusUpdateSchema.parse({
      ...task,
      // Diagnostic text can quote a provider; clients render errorCode with their own copy.
      errorMessage: null,
      results: normalizeGenerationTaskResults(task.results),
      queuePosition: null,
      etaSeconds: null,
      startedAt: task.startedAt?.toISOString() ?? null,
      finishedAt: task.finishedAt?.toISOString() ?? null,
      heartbeatAt: task.heartbeatAt?.toISOString() ?? null,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    }),
  );
}
