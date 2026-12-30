import { generationTaskStatusUpdateSchema } from "@repo/shared";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { generationTasks } from "../db/schema";
import { isDesktopMode } from "./desktop-security";
import { normalizeGenerationTaskResults } from "./generation-task-result-compat";
import { inputUploadPercent } from "./input-upload-progress";
import { projectChargeReceipt } from "./task-charge-receipt";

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
      // Keep polling lightweight. Read only the count from tagged or legacy image requests.
      requestedImageCount: sql<number | null>`case
        when ${generationTasks.type} = 'image_generate' and ${generationTasks.status} = 'succeeded'
        then case
          when ${generationTasks.requestPayload}->>'operation' = 'generate'
            then ${generationTasks.requestPayload} #> '{payload,numberOfImages}'
          when ${generationTasks.requestPayload}->>'operation' is null
            then ${generationTasks.requestPayload}->'numberOfImages'
        end
      end`,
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
      ...(isDesktopMode() && { inputUploadPercent: inputUploadPercent(task) }),
      chargeReceipt: projectChargeReceipt(task),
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
