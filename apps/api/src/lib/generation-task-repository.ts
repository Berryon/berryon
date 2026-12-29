import { and, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db } from "../db";
import type * as schema from "../db/schema";
import { generationTasks } from "../db/schema";
import { hasPendingSubmission, prepareDelivery } from "../worker/delivery-checkpoint";
import { isDesktopMode } from "./desktop-security";
import { finalizeGenerationTaskFailure } from "./generation-task-finalization";
import { isSelfHostMode } from "./self-host-mode";

export const MAX_TASK_ATTEMPTS = 3;
export const storageFailure = {
  errorCode: "GENERATION_STORAGE_FAILED",
  errorMessage:
    "Could not save the generated result before recovery expired. Check available disk space and storage permissions, then check the provider history before retrying.",
};
export const deliveryFailure = {
  errorCode: "GENERATION_DELIVERY_TIMEOUT",
  errorMessage:
    "Generation could not be delivered after repeated attempts. Your reservation was released. Please try again.",
};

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
  | "reservedMicroUsd"
  | "requestPayload"
  | "attemptCount"
> & { providerRequestId?: string | null; errorCode?: string | null };

type Database = PostgresJsDatabase<typeof schema>;

interface TimestampedOptions {
  now?: Date;
}

interface ClaimNextQueuedTaskOptions extends TimestampedOptions {
  staleAfterMs: number;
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
  constructor(
    private readonly database: Database = db,
    private readonly reclaimBefore?: Date,
    private readonly active?: ReadonlyMap<string, Promise<void>>,
  ) {}

  async getTaskById(taskId: string) {
    const [task] = await this.database
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));

    return task ?? null;
  }

  // Wait out a still-committing transaction before deciding whether its objects are disposable.
  async readStatusForCleanup(taskId: string) {
    try {
      const [row] = await this.database.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
        return tx
          .select({
            status: generationTasks.status,
            results: generationTasks.results,
            attemptCount: generationTasks.attemptCount,
          })
          .from(generationTasks)
          .where(eq(generationTasks.id, taskId))
          .for("update");
      });
      if (row) return row;
    } catch {
      // A failed read and a missing row are both ambiguous.
    }
    console.warn("[Worker] Cannot verify task status, retaining uploaded media", { taskId });
    return null;
  }

  async claimNextQueuedTask(
    options: ClaimNextQueuedTaskOptions,
  ): Promise<ClaimedGenerationTask | null> {
    const now = resolveNow(options.now);
    const staleBefore = new Date(
      Math.max(now.getTime() - options.staleAfterMs, this.reclaimBefore?.getTime() ?? -Infinity),
    );
    const nowIso = now.toISOString();
    const staleBeforeIso = staleBefore.toISOString();

    return this.database.transaction(async (tx) => {
      const claimedRows = await tx.execute<{ id: string; exhausted: boolean }>(sql`
      WITH queued_candidates AS (
        SELECT id, provider, attempt_count, priority, COALESCE(next_attempt_at, created_at) AS due_at, created_at
        FROM "generation_tasks"
        WHERE
          execution_engine = 'legacy_worker'
          AND deleted_at IS NULL
          AND status = 'queued'
          AND (
            next_attempt_at IS NULL
            OR next_attempt_at <= ${nowIso}::timestamptz
          )
        ORDER BY priority ASC, COALESCE(next_attempt_at, created_at) ASC, created_at ASC, id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      ),
      stale_running_candidates AS (
        SELECT id, provider, attempt_count, priority, COALESCE(next_attempt_at, created_at) AS due_at, created_at
        FROM "generation_tasks"
        WHERE
          execution_engine = 'legacy_worker'
          AND deleted_at IS NULL
          AND status = 'running'${
            this.active?.size && isSelfHostMode()
              ? sql` AND id NOT IN (${sql.join(
                  [...this.active.keys()].map((id) => sql`${id}`),
                  sql`, `,
                )})`
              : sql.empty()
          }
          AND COALESCE(heartbeat_at, started_at, updated_at, created_at) <= ${staleBeforeIso}::timestamptz
        ORDER BY priority ASC, COALESCE(next_attempt_at, created_at) ASC, created_at ASC, id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      ),
      candidate AS (
        SELECT id, ${isDesktopMode() ? sql`provider <> 'desktop_cloud' AND` : sql.empty()} attempt_count >= ${MAX_TASK_ATTEMPTS} AS exhausted
        FROM (
          SELECT * FROM queued_candidates
          UNION ALL
          SELECT * FROM stale_running_candidates
        ) AS combined
        ORDER BY priority ASC, due_at ASC, created_at ASC, id ASC
        LIMIT 1
      )
      UPDATE "generation_tasks" AS tasks
      SET
        status = 'running',
        attempt_count = tasks.attempt_count + CASE WHEN candidate.exhausted THEN 0 ELSE 1 END,
        next_attempt_at = NULL,
        started_at = COALESCE(tasks.started_at, ${nowIso}::timestamptz),
        heartbeat_at = ${nowIso}::timestamptz,
        finished_at = NULL,
        updated_at = ${nowIso}::timestamptz
      FROM candidate
      WHERE tasks.id = candidate.id
      RETURNING tasks.id, candidate.exhausted
    `);
      const claim = claimedRows[0];
      if (!claim) return null;

      // Keep the lock through the read and any terminal settlement. An exhausted
      // lease must never escape to a worker or race the previous attempt's commit.
      const [task] = await tx
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, claim.id));
      if (claim.exhausted) {
        const [continued] =
          isSelfHostMode() && task.providerRequestId
            ? await tx
                .update(generationTasks)
                .set({ attemptCount: task.attemptCount + 1 })
                .where(and(byCurrentClaimFence(task), hasPendingSubmission(tx, task, now)))
                .returning({ number: generationTasks.attemptCount })
            : [];
        if (!continued) {
          const failure =
            isSelfHostMode() && task.errorCode === "GENERATION_DELIVERY_RETRY"
              ? storageFailure
              : isSelfHostMode() && task.errorCode === "PROVIDER_RECOVERY_RETRY"
                ? { errorCode: "TIMEOUT", errorMessage: "Provider recovery deadline expired" }
                : deliveryFailure;
          await finalizeGenerationTaskFailure(task, { ...failure, durationMs: 0 }, tx);
          return null;
        }
        task.attemptCount = continued.number;
      }
      const running = { ...task, status: "running" as const };
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      if (!isDesktopMode() || task.provider !== "desktop_cloud") await prepareDelivery(running, tx);
      return running;
    });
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
}
