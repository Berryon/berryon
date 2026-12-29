import type { GenerationExecutionEngine } from "@repo/generation-core";
import type { GenerationTaskRequestPayload, GenerationTaskResult } from "@repo/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

type GenerationSchemaDependencies = {
  aiImages: { id: AnyPgColumn };
  projects: { id: AnyPgColumn };
  user: { id: AnyPgColumn };
};

export type { GenerationExecutionEngine };
export type GenerationExecutionPhase =
  | "dispatching"
  | "waiting_lane"
  | "submitting"
  | "submission_unknown"
  | "waiting_provider"
  | "materializing"
  | "finalizing";
export type GenerationAttemptStatus =
  | "prepared"
  | "submitting"
  | "submitted"
  | "submission_unknown"
  | "waiting_provider"
  | "succeeded"
  | "failed"
  | "cancelled";
export type GenerationDispatchOutboxStatus = "pending" | "dispatched" | "dead";

export function createGenerationTaskSchema({
  aiImages,
  projects,
  user,
}: GenerationSchemaDependencies) {
  const generationTaskTypeEnum = pgEnum("generation_task_type", [
    "image_generate",
    "video_generate",
    "video_edit",
  ]);

  const generationTaskStatusEnum = pgEnum("generation_task_status", [
    // Legacy database compatibility only. New tasks must start at queued.
    "awaiting_submission",
    "queued",
    "running",
    "succeeded",
    "failed",
    "cancelled",
  ]);

  const generationTaskReservationStatusEnum = pgEnum("generation_task_credits_reservation_status", [
    "pending",
    "reserved",
    "consumed",
    "refunded",
    "failed",
  ]);

  const generationTasks = pgTable(
    "generation_tasks",
    {
      id: uuid("id").primaryKey().defaultRandom(),
      projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
      userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
      type: generationTaskTypeEnum("type").notNull(),
      source: text("source").notNull().default("ui"),
      status: generationTaskStatusEnum("status").notNull().default("queued"),
      priority: integer("priority").notNull().default(0),
      requestPayload: jsonb("request_payload").$type<GenerationTaskRequestPayload>().notNull(),
      provider: text("provider").notNull(),
      providerModel: text("provider_model").notNull(),
      // Legacy credit reservation columns. Unused since the USD switch.
      creditsReserved: integer("credits_reserved").notNull().default(0),
      creditsFromDaily: integer("credits_from_daily").notNull().default(0),
      creditsFromSubscription: integer("credits_from_subscription").notNull().default(0),
      creditsFromPermanent: integer("credits_from_permanent").notNull().default(0),
      /** Amount debited from the balance at submission, in micro-USD. */
      reservedMicroUsd: bigint("reserved_micro_usd", { mode: "number" }).notNull().default(0),
      /** Final charge once settled (0 when refunded), in micro-USD. Null until settled. */
      chargedMicroUsd: bigint("charged_micro_usd", { mode: "number" }),
      // Column name predates the USD switch; the status applies to reservedMicroUsd.
      reservationStatus: generationTaskReservationStatusEnum("credits_reservation_status")
        .notNull()
        .default("pending"),
      providerTaskId: text("provider_task_id"),
      providerRequestId: text("provider_request_id"),
      errorCode: text("error_code"),
      errorMessage: text("error_message"),
      attemptCount: integer("attempt_count").notNull().default(0),
      nextAttemptAt: timestamp("next_attempt_at", { mode: "date", withTimezone: true }),
      // Legacy result columns kept for compatibility; new code reads from `results` JSONB.
      resultImageId: uuid("result_image_id").references(() => aiImages.id, {
        onDelete: "set null",
      }),
      resultImageIds: text("result_image_ids").array(),
      resultVideoId: uuid("result_video_id").references(() => aiImages.id, {
        onDelete: "set null",
      }),
      resultUrls: text("result_urls").array(),
      results: jsonb("results").$type<GenerationTaskResult[] | null>(),
      startedAt: timestamp("started_at", { mode: "date", withTimezone: true }),
      finishedAt: timestamp("finished_at", { mode: "date", withTimezone: true }),
      analyticsReportedAt: timestamp("analytics_reported_at", { mode: "date", withTimezone: true }),
      heartbeatAt: timestamp("heartbeat_at", { mode: "date", withTimezone: true }),
      deletedAt: timestamp("deleted_at", { mode: "date", withTimezone: true }),
      idempotencyKey: text("idempotency_key"),
      executionEngine: text("execution_engine")
        .$type<GenerationExecutionEngine>()
        .notNull()
        .default("legacy_worker"),
      workflowInstanceId: text("workflow_instance_id"),
      executionPhase: text("execution_phase").$type<GenerationExecutionPhase>(),
      cancellationRequestedAt: timestamp("cancellation_requested_at", {
        mode: "date",
        withTimezone: true,
      }),
      stateVersion: integer("state_version").notNull().default(0),
      createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
    },
    (t) => [
      index("generation_tasks_dequeue_idx")
        .on(t.priority, t.nextAttemptAt, t.createdAt)
        .where(sql`${t.status} = 'queued'`),
      index("generation_tasks_agent_updated_idx").on(t.updatedAt).where(sql`${t.source} = 'agent'`),
      index("generation_tasks_agent_run_id_idx")
        .on(sql`(${t.requestPayload} #>> '{metadata,agent,runId}')`)
        .where(sql`(${t.requestPayload} #>> '{metadata,agent,runId}') IS NOT NULL`),
      index("generation_tasks_user_active_idx")
        .on(t.userId)
        .where(sql`${t.status} IN ('queued', 'running') AND ${t.deletedAt} IS NULL`),
      index("generation_tasks_active_engine_idx")
        .on(t.executionEngine, t.status, t.updatedAt)
        .where(sql`${t.status} NOT IN ('succeeded', 'failed', 'cancelled')`),
      index("generation_tasks_user_project_created_idx")
        .on(t.userId, t.projectId, t.createdAt.desc(), t.id.desc())
        .where(sql`${t.deletedAt} IS NULL`),
      index("generation_tasks_agent_decompose_idx")
        .on(t.userId, t.projectId, t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst())
        .where(
          sql`${t.deletedAt} IS NULL AND ${t.source} = 'agent' AND ${t.requestPayload}->>'operation' = 'decompose'`,
        ),
      index("generation_tasks_analytics_due_idx")
        .on(t.finishedAt)
        .where(sql`${t.status} = 'succeeded' AND ${t.analyticsReportedAt} IS NULL`),
      index("generation_tasks_project_status_idx").on(t.projectId, t.status, t.createdAt),
      index("generation_tasks_user_created_idx").on(t.userId, t.createdAt),
      index("generation_tasks_user_project_updated_idx")
        .on(t.userId, t.projectId, t.updatedAt, t.id)
        .where(sql`${t.deletedAt} IS NULL`),
      index("generation_tasks_provider_request_id_idx").on(t.provider, t.providerRequestId),
      uniqueIndex("generation_tasks_provider_task_id_unique").on(t.providerTaskId),
      uniqueIndex("generation_tasks_idempotency_key_unique")
        .on(t.userId, t.idempotencyKey)
        .where(sql`${t.idempotencyKey} IS NOT NULL`),
      uniqueIndex("generation_tasks_workflow_instance_id_unique")
        .on(t.workflowInstanceId)
        .where(sql`${t.workflowInstanceId} IS NOT NULL`),
      check(
        "generation_tasks_request_payload_object_check",
        sql`jsonb_typeof(${t.requestPayload}) = 'object'`,
      ),
      check(
        "generation_tasks_execution_engine_check",
        sql`${t.executionEngine} IN ('legacy_worker', 'cloudflare_workflow')`,
      ),
      check(
        "generation_tasks_idempotency_key_length_check",
        sql`${t.idempotencyKey} IS NULL OR char_length(${t.idempotencyKey}) BETWEEN 1 AND 200`,
      ),
      check(
        "generation_tasks_execution_phase_check",
        sql`${t.executionPhase} IS NULL OR ${t.executionPhase} IN ('dispatching', 'waiting_lane', 'submitting', 'submission_unknown', 'waiting_provider', 'materializing', 'finalizing')`,
      ),
      check(
        "generation_tasks_workflow_identity_check",
        sql`${t.executionEngine} = 'legacy_worker' OR (${t.idempotencyKey} IS NOT NULL AND ${t.workflowInstanceId} IS NOT NULL)`,
      ),
      check(
        "generation_tasks_workflow_id_length_check",
        sql`${t.workflowInstanceId} IS NULL OR char_length(${t.workflowInstanceId}) BETWEEN 1 AND 100`,
      ),
      check("generation_tasks_state_version_check", sql`${t.stateVersion} >= 0`),
    ],
  );

  const generationAttempts = pgTable(
    "generation_attempts",
    {
      id: uuid("id").primaryKey().defaultRandom(),
      taskId: uuid("task_id")
        .notNull()
        .references(() => generationTasks.id, { onDelete: "cascade" }),
      number: integer("number").notNull(),
      submissionKey: text("submission_key").notNull(),
      provider: text("provider").notNull(),
      providerModel: text("provider_model").notNull(),
      providerEndpoint: text("provider_endpoint").notNull(),
      inputFingerprint: text("input_fingerprint").notNull(),
      status: text("status").$type<GenerationAttemptStatus>().notNull(),
      providerRequestId: text("provider_request_id"),
      callbackRequestId: text("callback_request_id"),
      providerOutputs: jsonb("provider_outputs").$type<unknown[]>(),
      recoveryPending: boolean("recovery_pending").notNull().default(false),
      providerDeadlineAt: timestamp("provider_deadline_at", {
        mode: "date",
        withTimezone: true,
      }).notNull(),
      pollCount: integer("poll_count").notNull().default(0),
      errorCode: text("error_code"),
      errorMessage: text("error_message"),
      startedAt: timestamp("started_at", { mode: "date", withTimezone: true }),
      finishedAt: timestamp("finished_at", { mode: "date", withTimezone: true }),
      createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
    },
    (t) => [
      index("generation_attempts_task_created_idx").on(t.taskId, t.createdAt),
      uniqueIndex("generation_attempts_provider_request_id_unique")
        .on(t.provider, t.providerRequestId)
        .where(sql`${t.providerRequestId} IS NOT NULL`),
      uniqueIndex("generation_attempts_task_number_unique").on(t.taskId, t.number),
      uniqueIndex("generation_attempts_submission_key_unique").on(t.submissionKey),
      check("generation_attempts_number_check", sql`${t.number} > 0`),
      check("generation_attempts_poll_count_check", sql`${t.pollCount} >= 0`),
      check(
        "generation_attempts_provider_outputs_array_check",
        sql`${t.providerOutputs} IS NULL OR jsonb_typeof(${t.providerOutputs}) = 'array'`,
      ),
      check(
        "generation_attempts_input_fingerprint_check",
        sql`${t.inputFingerprint} ~ '^[0-9a-f]{64}$'`,
      ),
      check(
        "generation_attempts_status_check",
        sql`${t.status} IN ('prepared', 'submitting', 'submitted', 'submission_unknown', 'waiting_provider', 'succeeded', 'failed', 'cancelled')`,
      ),
    ],
  );

  const generationDispatchOutbox = pgTable(
    "generation_dispatch_outbox",
    {
      id: uuid("id").primaryKey().defaultRandom(),
      taskId: uuid("task_id")
        .notNull()
        .references(() => generationTasks.id, { onDelete: "cascade" }),
      workflowInstanceId: text("workflow_instance_id").notNull(),
      status: text("status").$type<GenerationDispatchOutboxStatus>().notNull().default("pending"),
      attemptCount: integer("attempt_count").notNull().default(0),
      nextAttemptAt: timestamp("next_attempt_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
      lastError: text("last_error"),
      dispatchedAt: timestamp("dispatched_at", { mode: "date", withTimezone: true }),
      createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
    },
    (t) => [
      index("generation_dispatch_outbox_due_idx")
        .on(t.status, t.nextAttemptAt)
        .where(sql`${t.status} = 'pending'`),
      index("generation_dispatch_outbox_dead_idx")
        .on(t.nextAttemptAt)
        .where(sql`${t.status} = 'dead'`),
      uniqueIndex("generation_dispatch_outbox_task_id_unique").on(t.taskId),
      uniqueIndex("generation_dispatch_outbox_workflow_instance_id_unique").on(
        t.workflowInstanceId,
      ),
      check(
        "generation_dispatch_outbox_status_check",
        sql`${t.status} IN ('pending', 'dispatched', 'dead')`,
      ),
      check(
        "generation_dispatch_outbox_workflow_id_length_check",
        sql`char_length(${t.workflowInstanceId}) BETWEEN 1 AND 100`,
      ),
      check("generation_dispatch_outbox_attempt_count_check", sql`${t.attemptCount} >= 0`),
    ],
  );

  const generationLaneLeases = pgTable(
    "generation_lane_leases",
    {
      id: uuid("id").primaryKey().defaultRandom(),
      laneKey: text("lane_key").notNull(),
      taskId: uuid("task_id")
        .notNull()
        .references(() => generationTasks.id, { onDelete: "cascade" }),
      attemptId: uuid("attempt_id")
        .notNull()
        .unique()
        .references(() => generationAttempts.id, { onDelete: "cascade" }),
      leaseToken: text("lease_token").notNull().unique(),
      expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
      createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
      updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
        .notNull()
        .defaultNow(),
    },
    (t) => [
      index("generation_lane_leases_lane_expires_idx").on(t.laneKey, t.expiresAt),
      index("generation_lane_leases_task_id_idx").on(t.taskId),
    ],
  );

  return {
    generationTaskTypeEnum,
    generationTaskStatusEnum,
    generationTaskReservationStatusEnum,
    generationTasks,
    generationAttempts,
    generationDispatchOutbox,
    generationLaneLeases,
  };
}
