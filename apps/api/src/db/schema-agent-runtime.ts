import type {
  AgentComposerSegment,
  AgentContextInput,
  AgentEvent,
  AgentGenerationOverrides,
  AgentMessageSegment,
  AgentQuestion,
  AgentQuestionAnswer,
  AgentQuestionPrompt,
  AgentRunStatus,
  AgentSkillSnapshot,
  MoodboardContext,
} from "@repo/shared";
import { relations, sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AgentQuestionRuntimeContext } from "../routes/agent/agent-question-context";
import { projects, user } from "./schema";
import { agentMessages } from "./schema-agent-messages";

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").$type<AgentRunStatus>().notNull().default("running"),
    userMessageId: uuid("user_message_id").references(() => agentMessages.id, {
      onDelete: "set null",
    }),
    assistantMessageId: uuid("assistant_message_id").references(() => agentMessages.id, {
      onDelete: "set null",
    }),
    acceptsSteering: boolean("accepts_steering").notNull().default(false),
    selectedSkillId: text("selected_skill_id"),
    skillSnapshot: jsonb("skill_snapshot").$type<AgentSkillSnapshot | null>(),
    clientSubmissionId: uuid("client_submission_id"),
    model: text("model"),
    requestId: text("request_id"),
    releaseVersion: text("release_version"),
    stagedQuestion: jsonb("staged_question").$type<{
      toolCallId: string;
      question?: AgentQuestionPrompt;
      context: AgentQuestionRuntimeContext;
      assistantSegments: AgentMessageSegment[];
    }>(),
    requestSnapshot: jsonb("request_snapshot").$type<
      Record<string, unknown> | { r2Key: string; size: number } | null
    >(),
    // Null for runs from before Agent billing; see lib/agent-run-billing.ts.
    billingStatus: text("billing_status").$type<AgentRunBillingStatus>().default("pending"),
    chargedMicroUsd: bigint("charged_micro_usd", { mode: "number" }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_runs_updated_idx").on(table.updatedAt),
    index("agent_runs_project_created_idx").on(table.projectId, table.createdAt),
    index("agent_runs_project_running_idx")
      .on(table.projectId, table.updatedAt)
      .where(sql`${table.status} = 'running'`),
    index("agent_runs_user_created_idx").on(table.userId, table.createdAt),
    index("agent_runs_created_id_idx").on(table.createdAt, table.id),
    index("agent_runs_user_message_id_idx").on(table.userMessageId),
    index("agent_runs_assistant_message_id_idx").on(table.assistantMessageId),
    index("agent_runs_request_id_idx").on(table.requestId),
    index("agent_runs_staged_question_idx")
      .on(table.updatedAt)
      .where(sql`${table.stagedQuestion} IS NOT NULL`),
    uniqueIndex("agent_runs_submission_unique").on(
      table.userId,
      table.projectId,
      table.clientSubmissionId,
    ),
    index("agent_runs_billing_pending_idx")
      .on(table.updatedAt)
      .where(sql`${table.billingStatus} = 'pending'`),
  ],
);

export type AgentRunBillingStatus = "pending" | "charged" | "exempt";

export const agentIssues = pgTable("agent_issues", {
  id: uuid("id").primaryKey().defaultRandom(),
  fingerprint: text("fingerprint").notNull().unique(),
  signal: text("signal").notNull(),
  status: text("status").notNull().default("open"),
  revision: integer("revision").notNull().default(1),
  pr: integer("pr"),
  fixVersion: text("fix_version"),
  deployedAt: timestamp("deployed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentIssueOccurrences = pgTable(
  "agent_issue_occurrences",
  {
    issueId: uuid("issue_id")
      .notNull()
      .references(() => agentIssues.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    verdict: text("verdict").notNull(),
    source: text("source").notNull(),
    code: text("code"),
    firstChunkMs: integer("first_chunk_ms"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.issueId, table.runId] }),
    index("agent_issue_occurrences_run_id_idx").on(table.runId),
  ],
);

export const agentIssueHistory = pgTable("agent_issue_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  issueId: uuid("issue_id")
    .notNull()
    .references(() => agentIssues.id, { onDelete: "cascade" }),
  runId: uuid("run_id").references(() => agentRuns.id, { onDelete: "set null" }),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentHealthCursor = pgTable("agent_health_cursor", {
  id: text("id").primaryKey(),
  scannedAt: timestamp("scanned_at", { withTimezone: true }).notNull(),
});

/**
 * Billable supplier usage of an Agent run outside its main model steps
 * (`agent_steps`): auxiliary model calls and standalone web tool requests.
 */
export const agentRunUsage = pgTable(
  "agent_run_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    source: text("source").$type<AgentRunUsageSource>().notNull(),
    provider: text("provider"),
    model: text("model"),
    usage: jsonb("usage").$type<Record<string, unknown> | null>(),
    requests: integer("requests").notNull().default(0),
    settledAt: timestamp("settled_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_run_usage_run_idx").on(table.runId),
    index("agent_run_usage_unsettled_idx")
      .on(table.createdAt)
      .where(sql`${table.settledAt} IS NULL`),
  ],
);

export type AgentRunUsageSource =
  | "output_review"
  | "copy_verifier"
  | "image_output_count"
  | "visual_research"
  | "project_memory"
  | "deliverable_turn"
  | "web_search"
  | "web_fetch";

export const agentRunQuestions = pgTable(
  "agent_run_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    toolCallId: text("tool_call_id").notNull(),
    question: jsonb("question").$type<AgentQuestionPrompt>().notNull(),
    context: jsonb("context").$type<AgentQuestionRuntimeContext>().notNull(),
    status: text("status").$type<AgentQuestion["status"]>().notNull().default("pending"),
    answer: jsonb("answer").$type<AgentQuestionAnswer>(),
    needsContinuation: boolean("needs_continuation").notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
    continuationLeaseId: uuid("continuation_lease_id"),
    continuationLeaseExpiresAt: timestamp("continuation_lease_expires_at", {
      mode: "date",
      withTimezone: true,
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_run_questions_run_id_idx").on(table.runId),
    uniqueIndex("agent_questions_live_call_unique")
      .on(table.runId, table.toolCallId)
      .where(sql`${table.status} = 'pending' OR ${table.needsContinuation}`),
    uniqueIndex("agent_questions_pending_unique")
      .on(table.runId)
      .where(sql`${table.status} = 'pending'`),
    index("agent_questions_continuation_idx")
      .on(table.updatedAt)
      .where(sql`${table.needsContinuation}`),
    check(
      "agent_questions_state_check",
      sql`(${table.status} = 'answered' AND ${table.answer} IS NOT NULL) OR (${table.status} IN ('pending', 'cancelled') AND ${table.answer} IS NULL AND NOT ${table.needsContinuation})`,
    ),
  ],
);

// Column names, timestamp mirrors and indexes follow WorkflowsPG.getExportDDL("public") in @mastra/pg.
export const mastraWorkflowSnapshots = pgTable(
  "mastra_workflow_snapshot",
  {
    workflowName: text("workflow_name").notNull(),
    runId: text("run_id").notNull(),
    resourceId: text("resourceId"),
    berryonRunId: uuid("berryon_run_id")
      .generatedAlwaysAs(
        sql`CASE WHEN "workflow_name" IN ('agentic-loop', 'executionWorkflow') THEN "run_id"::uuid END`,
      )
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    snapshot: jsonb("snapshot").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt").notNull(),
    createdAtZ: timestamp("createdAtZ", { withTimezone: true }).defaultNow(),
    updatedAtZ: timestamp("updatedAtZ", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    unique("public_mastra_workflow_snapshot_workflow_name_run_id_key").on(
      table.workflowName,
      table.runId,
    ),
    index("mastra_workflow_snapshot_berryon_run_idx").on(table.berryonRunId),
    index("mastra_workflow_snapshot_name_createdat_idx").on(
      table.workflowName,
      table.createdAt.desc(),
    ),
    index("mastra_workflow_snapshot_name_status_createdat_idx").on(
      table.workflowName,
      sql`(${table.snapshot} ->> 'status')`,
      table.createdAt.desc(),
    ),
  ],
);

export const agentRunInputs = pgTable(
  "agent_run_inputs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientSubmissionId: uuid("client_submission_id").notNull(),
    sequence: bigserial("sequence", { mode: "number" }).notNull(),
    status: text("status").$type<"accepted" | "applied">().notNull().default("accepted"),
    content: jsonb("content").$type<AgentComposerSegment[]>().notNull(),
    persistedContent: jsonb("persisted_content").$type<AgentMessageSegment[]>().notNull(),
    message: text("message").notNull(),
    canvasContext: jsonb("canvas_context").$type<AgentContextInput>().notNull(),
    referenceImages: jsonb("reference_images").$type<string[]>().notNull(),
    skillSnapshot: jsonb("skill_snapshot").$type<AgentSkillSnapshot>(),
    generationOverrides: jsonb("generation_overrides").$type<AgentGenerationOverrides>(),
    moodboardContext: jsonb("moodboard_context").$type<MoodboardContext>(),
    userMessageId: uuid("user_message_id").references(() => agentMessages.id, {
      onDelete: "set null",
    }),
    stepIndex: integer("step_index"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    appliedAt: timestamp("applied_at", { mode: "date", withTimezone: true }),
  },
  (table) => [
    uniqueIndex("agent_run_inputs_submission_unique").on(
      table.userId,
      table.projectId,
      table.clientSubmissionId,
    ),
    index("agent_run_inputs_run_sequence_idx").on(table.runId, table.sequence),
    check("agent_run_inputs_status_check", sql`${table.status} IN ('accepted', 'applied')`),
  ],
);

export const agentEvents = pgTable(
  "agent_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").$type<AgentEvent["type"]>().notNull(),
    payload: jsonb("payload").$type<AgentEvent["payload"]>().notNull(),
    sequence: bigserial("sequence", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("agent_events_sequence_unique").on(table.sequence),
    index("agent_events_run_sequence_idx").on(table.runId, table.sequence),
    index("agent_events_run_created_idx").on(table.runId, table.createdAt),
    index("agent_events_project_created_idx").on(table.projectId, table.createdAt),
  ],
);

export const agentSteps = pgTable(
  "agent_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    turnIndex: integer("turn_index").notNull(),
    provider: text("provider").notNull().default("anthropic"),
    model: text("model"),
    requestHash: text("request_hash"),
    responseContent: jsonb("response_content").$type<unknown | null>(),
    stopReason: text("stop_reason"),
    usage: jsonb("usage").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_steps_run_created_idx").on(table.runId, table.createdAt),
    uniqueIndex("agent_steps_run_turn_unique").on(table.runId, table.turnIndex),
  ],
);

export const agentRunReviews = pgTable(
  "agent_run_reviews",
  {
    runId: uuid("run_id")
      .primaryKey()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    reviewerUserId: text("reviewer_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    resultScore: integer("result_score").notNull(),
    visualRichnessScore: integer("visual_richness_score").notNull(),
    processScore: integer("process_score").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("agent_run_reviews_result_score_check", sql`${table.resultScore} BETWEEN 1 AND 5`),
    check(
      "agent_run_reviews_visual_richness_score_check",
      sql`${table.visualRichnessScore} BETWEEN 1 AND 5`,
    ),
    check("agent_run_reviews_process_score_check", sql`${table.processScore} BETWEEN 1 AND 5`),
  ],
);

export const agentRunsRelations = relations(agentRuns, ({ one, many }) => ({
  project: one(projects, {
    fields: [agentRuns.projectId],
    references: [projects.id],
  }),
  user: one(user, {
    fields: [agentRuns.userId],
    references: [user.id],
  }),
  userMessage: one(agentMessages, {
    fields: [agentRuns.userMessageId],
    references: [agentMessages.id],
    relationName: "agentRunUserMessage",
  }),
  assistantMessage: one(agentMessages, {
    fields: [agentRuns.assistantMessageId],
    references: [agentMessages.id],
    relationName: "agentRunAssistantMessage",
  }),
  inputs: many(agentRunInputs),
  events: many(agentEvents),
  steps: many(agentSteps),
  review: one(agentRunReviews),
}));

export const agentEventsRelations = relations(agentEvents, ({ one }) => ({
  run: one(agentRuns, {
    fields: [agentEvents.runId],
    references: [agentRuns.id],
  }),
  project: one(projects, {
    fields: [agentEvents.projectId],
    references: [projects.id],
  }),
  user: one(user, {
    fields: [agentEvents.userId],
    references: [user.id],
  }),
}));

export const agentStepsRelations = relations(agentSteps, ({ one }) => ({
  run: one(agentRuns, {
    fields: [agentSteps.runId],
    references: [agentRuns.id],
  }),
}));

export const agentRunReviewsRelations = relations(agentRunReviews, ({ one }) => ({
  run: one(agentRuns, {
    fields: [agentRunReviews.runId],
    references: [agentRuns.id],
  }),
  reviewer: one(user, {
    fields: [agentRunReviews.reviewerUserId],
    references: [user.id],
  }),
}));

export const agentRunInputsRelations = relations(agentRunInputs, ({ one }) => ({
  run: one(agentRuns, { fields: [agentRunInputs.runId], references: [agentRuns.id] }),
}));
