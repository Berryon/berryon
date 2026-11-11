import type {
  AgentComposerSegment,
  AgentContextInput,
  AgentEvent,
  AgentGenerationOverrides,
  AgentMessageSegment,
  AgentRunStatus,
  AgentSkillSnapshot,
  MoodboardContext,
} from "@repo/shared";
import { relations, sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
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
    requestSnapshot: jsonb("request_snapshot").$type<
      Record<string, unknown> | { r2Key: string; size: number } | null
    >(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_runs_project_created_idx").on(table.projectId, table.createdAt),
    index("agent_runs_user_created_idx").on(table.userId, table.createdAt),
    index("agent_runs_created_id_idx").on(table.createdAt, table.id),
    index("agent_runs_user_message_id_idx").on(table.userMessageId),
    index("agent_runs_assistant_message_id_idx").on(table.assistantMessageId),
    index("agent_runs_request_id_idx").on(table.requestId),
    uniqueIndex("agent_runs_submission_unique").on(
      table.userId,
      table.projectId,
      table.clientSubmissionId,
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
