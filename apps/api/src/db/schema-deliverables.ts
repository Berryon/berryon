import type {
  AspectRatio,
  DeliverableBindings,
  DeliverableSkillDefinition,
  GenerationTaskMetadata,
} from "@repo/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { SubmitGenerationRequest } from "../lib/generation-task-pricing";
import { aiImages, projects, user } from "./schema";
import { agentRuns } from "./schema-agent-runtime";

export type SlotRequest = Extract<
  SubmitGenerationRequest,
  { type: "image_generate" | "image_background_remove" }
>;
export type ExpectedSlot = {
  framing?: { aspectRatio: AspectRatio; width?: number; height?: number };
  approvedLineage?: Record<string, string>;
  retryToken?: string;
  key: string;
  role: string;
  index: number;
  dependsOn: string[];
  /** Approved slot price in micro-USD. Missing on deliverables quoted before the USD switch. */
  microUsd: number;
  /** Legacy approved price in credits. */
  credits?: number;
  state: "pending" | "running" | "ready" | "failed" | "paused";
  attempt: number;
  acceptedAssetId: string | null;
  failureReason: string | null;
};
export type ApprovedQuote = {
  remaining?: Omit<ApprovedQuote, "remaining">;
  breakdown: { slotKey: string; microUsd: number }[];
  /** Total in micro-USD. */
  total: number;
  expiresAt: string;
  quoteToken: string;
};
export const deliverables = pgTable(
  "agent_deliverables",
  {
    // A deliverable and its originating run share one immutable identity.
    id: uuid("id")
      .primaryKey()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    submissionId: uuid("submission_id").notNull(),
    snapshot: jsonb("snapshot").$type<DeliverableSkillDefinition>().notNull(),
    bindings: jsonb("bindings").$type<DeliverableBindings>().notNull(),
    direction: text("direction").notNull(),
    quote: jsonb("quote").$type<ApprovedQuote>().notNull(),
    slots: jsonb("slots").$type<ExpectedSlot[]>().notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).defaultNow(),
    lease: uuid("lease"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    modelFailures: integer("model_failures").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("agent_deliverables_submission_idx").on(t.userId, t.projectId, t.submissionId),
    index("agent_deliverables_due_idx").on(t.dueAt).where(sql`${t.dueAt} IS NOT NULL`),
  ],
);
export const deliverableAttempts = pgTable(
  "agent_deliverable_attempts",
  {
    // Allocate the eventual generation task ID before the first admission.
    id: uuid("id").primaryKey().defaultRandom(),
    deliverableId: uuid("deliverable_id").notNull(),
    slotKey: text("slot_key").notNull(),
    number: integer("number").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    fingerprint: text("fingerprint").notNull(),
    request: jsonb("request").$type<SlotRequest>().notNull(),
    lineage: jsonb("lineage").$type<Record<string, string>>().notNull(),
    // Legacy approved price in credits. New attempts write 0 and use microUsd.
    credits: integer("credits").notNull().default(0),
    /** Approved slot price in micro-USD. Null on attempts created before the USD switch. */
    microUsd: bigint("micro_usd", { mode: "number" }),
    metadata: jsonb("metadata").$type<GenerationTaskMetadata>().notNull(),
    resultAssetId: uuid("result_asset_id").references(() => aiImages.id, { onDelete: "set null" }),
    failureReason: text("failure_reason"),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "deliverable_attempt_pack_fk",
      columns: [t.deliverableId],
      foreignColumns: [deliverables.id],
    }).onDelete("cascade"),
    uniqueIndex("agent_deliverable_attempt_slot_idx").on(t.deliverableId, t.slotKey, t.number),
  ],
);
export type Pack = typeof deliverables.$inferSelect;
export type Attempt = typeof deliverableAttempts.$inferSelect;
