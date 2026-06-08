import { and, eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db } from "../db";
import { generationTasks } from "../db/schema";
import type * as schema from "../db/schema";

export type GenerationTaskRecord = typeof generationTasks.$inferSelect;
export type ClaimedGenerationTask = GenerationTaskRecord & { status: "running" };
export type TaskClaimFence = Pick<ClaimedGenerationTask, "id" | "attemptCount">;
export type ClaimedTaskExecutionPayload = Pick<
  ClaimedGenerationTask,
  | "id"
  | "projectId"
  | "userId"
  | "status"
  | "type"
  | "provider"
  | "providerModel"
  | "providerTaskId"
  | "creditsReserved"
  | "requestPayload"
  | "attemptCount"
> & { providerRequestId?: string | null };

type Database = PostgresJsDatabase<typeof schema>;

interface TimestampedOptions {
  now?: Date;
}

interface ClaimNextQueuedTaskOptions extends TimestampedOptions {
  staleAfterMs: number;
}

interface MarkSucceededOptions extends TimestampedOptions {
  providerTaskId?: string | null;
  providerRequestId?: string | null;
}

interface MarkFailedOptions extends TimestampedOptions {
  errorCode?: string | null;
  errorMessage?: string | null;
}

interface RequeueTaskOptions extends TimestampedOptions {
  errorCode?: string | null;
  errorMessage?: string | null;
  retryAfterMs?: number | null;
}

function resolveNow(now?: Date) {
  return now ?? new Date();
}

function byCurrentClaimFence(claim: TaskClaimFence) {
  return and(
    eq(generationTasks.id, claim.id),
    eq(generationTasks.attemptCount, claim.attemptCount),
    eq(generationTasks.status, "running"),
  );
}

export class GenerationTaskRepository {
  constructor(private readonly database: Database = db) {}

  async getTaskById(taskId: string) {
    const [task] = await this.database
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));

    return task ?? null;
  }

  async claimNextQueuedTask(
    options: ClaimNextQueuedTaskOptions,
  ): Promise<ClaimedGenerationTask | null> {
    const now = resolveNow(options.now);
    const staleBefore = new Date(now.getTime() - options.staleAfterMs);
    const nowIso = now.toISOString();
    const staleBeforeIso = staleBefore.toISOString();

    const claimedRows = (await this.database.execute(sql`
      WITH candidate AS (
        SELECT id
        FROM "generation_tasks"
        WHERE
          deleted_at IS NULL
          AND (
            (
              status = 'queued'
              AND (
                next_attempt_at IS NULL
                OR next_attempt_at <= ${nowIso}::timestamptz
              )
            )
            OR (
              status = 'running'
              AND COALESCE(heartbeat_at, started_at, updated_at, created_at) <= ${staleBeforeIso}::timestamptz
            )
          )
        ORDER BY priority ASC, COALESCE(next_attempt_at, created_at) ASC, created_at ASC, id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE "generation_tasks" AS tasks
      SET
        status = 'running',
        attempt_count = tasks.attempt_count + 1,
        next_attempt_at = NULL,
        started_at = COALESCE(tasks.started_at, ${nowIso}::timestamptz),
        heartbeat_at = ${nowIso}::timestamptz,
        finished_at = NULL,
        updated_at = ${nowIso}::timestamptz
      FROM candidate
      WHERE tasks.id = candidate.id
      RETURNING tasks.id
    `)) as unknown as Array<{ id: string }>;

    const claimedId = claimedRows[0]?.id;
    if (!claimedId) {
      return null;
    }

    const claimedTask = await this.getTaskById(claimedId);
    if (!claimedTask || claimedTask.status !== "running") {
      return null;
    }

    return claimedTask as ClaimedGenerationTask;
  }

  async updateHeartbeat(claim: TaskClaimFence, options: TimestampedOptions = {}) {
    const now = resolveNow(options.now);
    const [task] = await this.database
      .update(generationTasks)
      .set({
        heartbeatAt: now,
        updatedAt: now,
      })
      .where(byCurrentClaimFence(claim))
      .returning();

    return task ?? null;
  }

  async markSucceeded(claim: TaskClaimFence, options: MarkSucceededOptions = {}) {
    const now = resolveNow(options.now);
    const [task] = await this.database
      .update(generationTasks)
      .set({
        status: "succeeded",
        providerTaskId: options.providerTaskId,
        providerRequestId: options.providerRequestId,
        finishedAt: now,
        updatedAt: now,
      })
      .where(byCurrentClaimFence(claim))
      .returning();

    return task ?? null;
  }

  async markFailed(claim: TaskClaimFence, options: MarkFailedOptions = {}) {
    const now = resolveNow(options.now);
    const [task] = await this.database
      .update(generationTasks)
      .set({
        status: "failed",
        errorCode: options.errorCode ?? null,
        errorMessage: options.errorMessage ?? null,
        finishedAt: now,
        updatedAt: now,
      })
      .where(byCurrentClaimFence(claim))
      .returning();

    return task ?? null;
  }

  async requeueTask(claim: TaskClaimFence, options: RequeueTaskOptions = {}) {
    const now = resolveNow(options.now);
    const nextAttemptAt =
      options.retryAfterMs && options.retryAfterMs > 0
        ? new Date(now.getTime() + options.retryAfterMs)
        : null;
    const [task] = await this.database
      .update(generationTasks)
      .set({
        status: "queued",
        errorCode: options.errorCode ?? null,
        errorMessage: options.errorMessage ?? null,
        nextAttemptAt,
        heartbeatAt: null,
        updatedAt: now,
      })
      .where(byCurrentClaimFence(claim))
      .returning();

    return task ?? null;
  }

  async cancelQueuedTask(taskId: string, options: TimestampedOptions = {}) {
    const now = resolveNow(options.now);
    const [task] = await this.database
      .update(generationTasks)
      .set({
        status: "cancelled",
        finishedAt: now,
        updatedAt: now,
      })
      .where(and(eq(generationTasks.id, taskId), eq(generationTasks.status, "queued")))
      .returning();

    return task ?? null;
  }
}
