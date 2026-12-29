import type {
  BalanceLedgerType,
  ChatComposerMode,
  FlowAudioSubmission,
  FlowProposal,
  FlowRunStatus,
  FlowStepPhase,
  FlowStepReceipt,
  NodeFlowDocument,
  NodeFlowSubmission,
  PlanTier,
  ReferenceCard,
  SignupAttribution,
  SubscriptionBillingInterval,
  SubscriptionStatus,
} from "@repo/shared";
import { relations, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  bigserial,
  boolean,
  check,
  date,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createGenerationTaskSchema } from "./schema-generation-tasks";

export * from "./schema-agent-messages";
export * from "./schema-agent-runtime";
export * from "./schema-assets";
export * from "./schema-brand-kits";
export * from "./schema-byok";
export * from "./schema-flow-showcases";
export * from "./schema-flow-templates";
export * from "./schema-media-uploads";
export * from "./schema-moodboards";
export * from "./schema-payment-notifications";
export * from "./schema-project-agent-memories";
export * from "./schema-project-review";
export * from "./schema-reward-events";
export * from "./schema-security-events";
export * from "./schema-subjects";
export * from "./schema-teams";
export * from "./schema-tts";

import { agentMessages } from "./schema-agent-messages";
import { assetFolders, assets } from "./schema-assets";
import { brandKits } from "./schema-brand-kits";
import { moodboards } from "./schema-moodboards";

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    handle: text("handle").unique(),
    bio: text("bio"),
    website: text("website"),
    /** Account balance in micro-USD (1 USD = 1,000,000). The only spendable balance. */
    balanceMicroUsd: bigint("balance_micro_usd", { mode: "number" }).notNull().default(0),
    // Legacy credit pools. Unused since the USD switch; dropped in a later migration.
    credits: integer("credits").notNull().default(0),
    dailyBalance: integer("daily_balance").notNull().default(0),
    subscriptionBalance: integer("subscription_balance").notNull().default(0),
    permanentBalance: integer("permanent_balance").notNull().default(0),
    timezone: text("timezone").notNull().default("UTC"),
    dailyGrantedAt: date("daily_granted_at", { mode: "string" }),
    subscriptionGrantedAt: date("subscription_granted_at", { mode: "string" }),
    planTier: text("plan_tier").$type<PlanTier>().notNull().default("free"),
    subscriptionStatus: text("subscription_status")
      .$type<SubscriptionStatus>()
      .notNull()
      .default("inactive"),
    subscriptionBillingInterval: text(
      "subscription_billing_interval",
    ).$type<SubscriptionBillingInterval>(),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    role: text("role").default("user"),
    banned: boolean("banned").default(false),
    banReason: text("ban_reason"),
    banExpires: timestamp("ban_expires", { mode: "date", withTimezone: true }),
    subscriptionCurrentPeriodStart: timestamp("subscription_current_period_start", {
      mode: "date",
      withTimezone: true,
    }),
    subscriptionCurrentPeriodEnd: timestamp("subscription_current_period_end", {
      mode: "date",
      withTimezone: true,
    }),
    subscriptionCancelAtPeriodEnd: boolean("subscription_cancel_at_period_end")
      .notNull()
      .default(false),
    referralCode: text("referral_code").unique(),
    referredBy: text("referred_by"),
    signupAttribution: jsonb("signup_attribution").$type<SignupAttribution>(),
    analyticsIdentity: jsonb("analytics_identity").$type<{
      clientId: string;
      sessionId: string | null;
    }>(),
    signupBonusEvaluatedAt: timestamp("signup_bonus_evaluated_at", {
      mode: "date",
      withTimezone: true,
    }),
    // Column name predates the USD switch; true once the user has paid for any top-up.
    hasPurchased: boolean("has_purchased_credits").notNull().default(false),
    assetLibraryInitializedAt: timestamp("asset_library_initialized_at", {
      mode: "date",
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("user_stripe_subscription_id_idx")
      .on(table.stripeSubscriptionId)
      .where(sql`${table.stripeSubscriptionId} IS NOT NULL`),
    index("user_stripe_customer_id_idx")
      .on(table.stripeCustomerId)
      .where(sql`${table.stripeCustomerId} IS NOT NULL`),
  ],
);
export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
  },
  (table) => [
    index("session_user_created_idx").on(table.userId, table.createdAt.desc()),
    index("session_expires_at_idx").on(table.expiresAt),
  ],
);

export const blockedIps = pgTable("blocked_ips", {
  ipAddress: text("ip_address").primaryKey(),
  blockedBy: text("blocked_by").notNull(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

// Stores reusable, session-bound generation clearance.
export const generationTickets = pgTable(
  "generation_tickets",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull(),
    action: text("action").notNull(),
    payloadHash: text("payload_hash").notNull(),
    expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("generation_tickets_expires_at_idx").on(table.expiresAt)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      mode: "date",
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      mode: "date",
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    index("account_provider_account_idx").on(table.providerId, table.accountId),
  ],
);
// Verification tokens table — email verification, managed by Better Auth
export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);
// Orders table — balance top-up transactions
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    packageId: text("package_id").notNull(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("usd"),
    // Legacy credit-pack grant. New orders write 0 and use balanceMicroUsdGranted.
    credits: integer("credits").notNull().default(0),
    /** Balance granted by this order, in micro-USD. Null for legacy credit-pack orders. */
    balanceMicroUsdGranted: bigint("balance_micro_usd_granted", { mode: "number" }),
    status: text("status").notNull().default("pending"),
    stripeSessionId: text("stripe_session_id").notNull().unique(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orders_user_id_idx").on(table.userId),
    index("orders_user_status_created_idx").on(table.userId, table.status, table.createdAt.desc()),
  ],
);

export const stripeWebhookEvents = pgTable("stripe_webhook_events", {
  stripeEventId: text("stripe_event_id").primaryKey(),
  type: text("type").notNull(),
  objectId: text("object_id"),
  processingStatus: text("processing_status").notNull().default("processing"),
  errorMessage: text("error_message"),
  processedAt: timestamp("processed_at", { mode: "date", withTimezone: true }),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const projectFolders = pgTable(
  "project_folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // NULL means a root-level folder.
    parentId: uuid("parent_id"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_project_folders_user_id").on(table.userId)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    brandKitId: uuid("brand_kit_id").references(() => brandKits.id, { onDelete: "set null" }),
    // Deleting a folder moves its projects to Unfiled instead of deleting them.
    folderId: uuid("folder_id").references(() => projectFolders.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description"),
    defaultChatComposerMode: text("default_chat_composer_mode").$type<ChatComposerMode>(),
    // tldraw canvas state stored as JSON
    canvasData: json("canvas_data").notNull().default([]),
    editorType: text("editor_type").$type<"canvas" | "flow">().notNull().default("canvas"),
    canvasRevision: bigint("canvas_revision", { mode: "number" }).notNull().default(0),
    reviewRevision: bigint("review_revision", { mode: "number" }).notNull().default(0),
    // Optional preview thumbnail (R2 URL)
    thumbnail: text("thumbnail"),
    isPublic: boolean("is_public").notNull().default(false),
    // Soft delete support
    deletedAt: timestamp("deleted_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("projects_user_updated_idx")
      .on(table.userId, table.updatedAt.desc(), table.id.desc())
      .where(sql`${table.deletedAt} IS NULL`),
    index("projects_user_folder_updated_idx")
      .on(table.userId, table.folderId, table.updatedAt.desc(), table.id.desc())
      .where(sql`${table.deletedAt} IS NULL`),
    index("projects_user_editor_updated_idx")
      .on(
        table.userId,
        table.editorType,
        table.updatedAt.desc().nullsFirst(),
        table.id.desc().nullsFirst(),
      )
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const flowRuns = pgTable(
  "flow_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    groupId: text("group_id").notNull(),
    agent: jsonb("agent").$type<{
      proposal: FlowProposal;
      titles: Record<string, string>;
    }>(),
    continued: boolean("continued").notNull().default(false),
    approvalId: uuid("approval_id").notNull(),
    commandHash: text("command_hash").notNull(),
    sequence: bigserial("sequence", { mode: "number" }).notNull(),
    snapshot: jsonb("snapshot").$type<NodeFlowDocument>(),
    approvedMicroUsd: bigint("approved_micro_usd", { mode: "number" }).notNull(),
    status: text("status").$type<FlowRunStatus>().notNull().default("active"),
    reason: text("reason"),
    version: integer("version").notNull().default(0),
    dueAt: timestamp("due_at", { withTimezone: true }).defaultNow(),
    lease: uuid("lease"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    projectedRevision: integer("projected_revision"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("flow_runs_proposal").on(t.projectId, t.groupId).where(sql`${t.agent} is not null`),
    uniqueIndex("flow_runs_approval").on(t.userId, t.projectId, t.approvalId),
    uniqueIndex("flow_runs_revision").on(t.projectId, t.projectedRevision),
    index("flow_runs_due").on(t.dueAt).where(sql`${t.dueAt} is not null`),
    index("flow_runs_project").on(t.projectId, t.sequence),
    check("flow_runs_total", sql`${t.approvedMicroUsd} >= 0`),
  ],
);

export const flowRunSteps = pgTable(
  "flow_run_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => flowRuns.id, { onDelete: "cascade" }),
    nodeId: text("node_id").notNull(),
    ordinal: integer("ordinal").notNull(),
    dependencies: text("dependencies").array().notNull(),
    approvedMicroUsd: bigint("approved_micro_usd", { mode: "number" }).notNull(),
    submissionKey: uuid("submission_key").notNull().defaultRandom(),
    phase: text("phase").$type<FlowStepPhase>().notNull(),
    submission: jsonb("submission").$type<
      (NodeFlowSubmission | FlowAudioSubmission) & { balancePausedAt?: number }
    >(),
    receipt: jsonb("receipt").$type<FlowStepReceipt>(),
    attached: boolean("attached").notNull().default(false),
    failures: integer("failures").notNull().default(0),
    errorCode: text("error_code"),
  },
  (t) => [
    uniqueIndex("flow_steps_node").on(t.runId, t.nodeId),
    uniqueIndex("flow_steps_key").on(t.submissionKey),
    check("flow_steps_cap", sql`${t.approvedMicroUsd} >= 0`),
  ],
);

export const projectAgentFiles = pgTable(
  "project_agent_files",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    kind: text("kind").$type<"reference_card">().notNull(),
    content: jsonb("content").$type<ReferenceCard>().notNull(),
    revision: integer("revision").default(1).notNull(),
    createdByRunId: uuid("created_by_run_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.path] }),
    check("project_agent_files_kind", sql`${t.kind} = 'reference_card'`),
  ],
);

export const aiImages = pgTable(
  "ai_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    source: text("source").notNull().default("ai"),
    mediaType: text("media_type").notNull().default("image"),
    prompt: text("prompt"),
    negativePrompt: text("negative_prompt"),
    model: text("model"),
    aspectRatio: text("aspect_ratio"),
    resolution: text("resolution"),
    imageSize: text("image_size"),
    sourceVideoId: uuid("source_video_id").references((): AnyPgColumn => aiImages.id, {
      onDelete: "set null",
    }),
    originalFileName: text("original_file_name"),
    r2Key: text("r2_key").notNull().unique(),
    r2Url: text("r2_url").notNull(),
    // Persisted WebP cover for videos (null for images and legacy rows).
    coverR2Url: text("cover_r2_url"),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    fileSize: integer("file_size").notNull(),
    mimeType: text("mime_type").notNull().default("image/png"),
    duration: integer("duration"),
    // Legacy credit charge. Unused since the USD switch.
    creditsUsed: integer("credits_used").notNull().default(0),
    /** Share of the generation charge attributed to this asset, in micro-USD. */
    costMicroUsd: bigint("cost_micro_usd", { mode: "number" }),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    status: text("status").notNull().default("completed"),
    error: text("error"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ai_images_project_created_idx").on(t.projectId, t.createdAt.desc().nullsFirst()),
    index("ai_images_user_created_idx").on(t.userId, t.createdAt.desc()),
    index("ai_images_project_media_created_idx")
      .on(t.userId, t.projectId, t.createdAt, t.id)
      .where(
        sql`${t.status} = 'completed' AND ${t.mediaType} IN ('image', 'video') AND ${t.r2Url} <> '' AND ${t.width} > 0 AND ${t.height} > 0`,
      ),
  ],
);

const generationTaskSchema = createGenerationTaskSchema({ aiImages, projects, user });

export const {
  generationTaskTypeEnum,
  generationTaskStatusEnum,
  generationTaskReservationStatusEnum,
  generationTasks,
  generationAttempts,
  generationDispatchOutbox,
  generationLaneLeases,
} = generationTaskSchema;

export const aiUsageHistory = pgTable(
  "ai_usage_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    imageId: uuid("image_id").references(() => aiImages.id, { onDelete: "set null" }),
    operation: text("operation").notNull(), // text-to-image, image-upscale, background-remove
    model: text("model").notNull(),
    provider: text("provider").notNull().default("unknown"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    // Legacy credit charge. Unused since the USD switch.
    creditsCharged: integer("credits_charged").notNull().default(0),
    chargedMicroUsd: bigint("charged_micro_usd", { mode: "number" }),
    durationMs: integer("duration_ms"),
    success: boolean("success").notNull(),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ai_usage_history_user_created_idx").on(table.userId, table.createdAt.desc())],
);

// Legacy credit ledger. Read-only since the USD switch; see balanceLedger.
export const creditRecords = pgTable(
  "credit_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Record type: signup_bonus, purchase, generation, inpaint, upscale, video, manual_grant, referral, daily_grant
    type: text("type").notNull(),
    // Positive for additions, negative for deductions
    amount: integer("amount").notNull(),
    balanceBefore: integer("balance_before").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    // Optional metadata (e.g. orderId, projectId, model, reason)
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("credit_records_user_created_idx").on(table.userId, table.createdAt.desc()),
    index("credit_records_user_type_idx").on(table.userId, table.type),
    index("credit_records_user_task_idx").on(table.userId, sql`(${table.metadata}->>'taskId')`),
  ],
);

/**
 * Balance ledger in micro-USD. Every balance change writes one row with the
 * balance before and after it.
 */
export const balanceLedger = pgTable(
  "balance_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").$type<BalanceLedgerType>().notNull(),
    // Positive for additions, negative for deductions
    amountMicroUsd: bigint("amount_micro_usd", { mode: "number" }).notNull(),
    balanceBeforeMicroUsd: bigint("balance_before_micro_usd", { mode: "number" }).notNull(),
    balanceAfterMicroUsd: bigint("balance_after_micro_usd", { mode: "number" }).notNull(),
    // Optional metadata (e.g. orderId, projectId, taskId, model, reason)
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("balance_ledger_user_created_idx").on(table.userId, table.createdAt.desc()),
    index("balance_ledger_user_created_id_idx").on(
      table.userId,
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("balance_ledger_user_type_idx").on(table.userId, table.type),
    index("balance_ledger_user_task_idx").on(table.userId, sql`(${table.metadata}->>'taskId')`),
  ],
);

export const feedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // bug, feature, general
  message: text("message").notNull(),
  status: text("status").notNull().default("open"), // open, in_progress, resolved, closed
  adminNotes: text("admin_notes"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const referrals = pgTable(
  "referrals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referrerId: text("referrer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    referredId: text("referred_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    referrerCreditsAwarded: integer("referrer_credits_awarded").notNull(),
    referredCreditsAwarded: integer("referred_credits_awarded").notNull(),
    referrerRewardStatus: text("referrer_reward_status").notNull().default("pending"),
    referrerRewardQualifiedAt: timestamp("referrer_reward_qualified_at", {
      mode: "date",
      withTimezone: true,
    }),
    referrerRewardAwardedAt: timestamp("referrer_reward_awarded_at", {
      mode: "date",
      withTimezone: true,
    }),
    referrerRewardBlockedReason: text("referrer_reward_blocked_reason"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("referrals_referred_pending_idx")
      .on(table.referredId)
      .where(sql`${table.referrerRewardStatus} = 'pending'`),
  ],
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  orders: many(orders),
  projects: many(projects),
  aiImages: many(aiImages),
  aiUsageHistory: many(aiUsageHistory),
  creditRecords: many(creditRecords),
  balanceLedger: many(balanceLedger),
  feedback: many(feedback),
  agentMessages: many(agentMessages),
  assets: many(assets),
  assetFolders: many(assetFolders),
  moodboards: many(moodboards),
}));
export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));
export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));
export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(user, {
    fields: [orders.userId],
    references: [user.id],
  }),
}));
export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(user, {
    fields: [projects.userId],
    references: [user.id],
  }),
  images: many(aiImages),
  agentMessages: many(agentMessages),
}));
export const aiImagesRelations = relations(aiImages, ({ one, many }) => ({
  project: one(projects, {
    fields: [aiImages.projectId],
    references: [projects.id],
  }),
  user: one(user, {
    fields: [aiImages.userId],
    references: [user.id],
  }),
  sourceVideo: one(aiImages, {
    fields: [aiImages.sourceVideoId],
    references: [aiImages.id],
    relationName: "videoDerivatives",
  }),
  derivedVideos: many(aiImages, {
    relationName: "videoDerivatives",
  }),
}));
export const creditRecordsRelations = relations(creditRecords, ({ one }) => ({
  user: one(user, {
    fields: [creditRecords.userId],
    references: [user.id],
  }),
}));
export const balanceLedgerRelations = relations(balanceLedger, ({ one }) => ({
  user: one(user, {
    fields: [balanceLedger.userId],
    references: [user.id],
  }),
}));
export const feedbackRelations = relations(feedback, ({ one }) => ({
  user: one(user, {
    fields: [feedback.userId],
    references: [user.id],
  }),
}));
export const agentMessagesRelations = relations(agentMessages, ({ one }) => ({
  project: one(projects, {
    fields: [agentMessages.projectId],
    references: [projects.id],
  }),
  user: one(user, {
    fields: [agentMessages.userId],
    references: [user.id],
  }),
}));
export const referralsRelations = relations(referrals, ({ one }) => ({
  referrer: one(user, {
    fields: [referrals.referrerId],
    references: [user.id],
  }),
}));
export const aiUsageHistoryRelations = relations(aiUsageHistory, ({ one }) => ({
  user: one(user, {
    fields: [aiUsageHistory.userId],
    references: [user.id],
  }),
  project: one(projects, {
    fields: [aiUsageHistory.projectId],
    references: [projects.id],
  }),
  image: one(aiImages, {
    fields: [aiUsageHistory.imageId],
    references: [aiImages.id],
  }),
}));
export * from "./schema-deliverables";
export * from "./schema-explore";

export const desktopAccessTokens = pgTable(
  "desktop_access_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    deviceName: text("device_name").notNull(),
    platform: text("platform").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("desktop_access_tokens_user_id_idx").on(t.userId)],
);

export const desktopTaskRoutes = pgTable("desktop_task_routes", {
  taskId: uuid("task_id")
    .primaryKey()
    .references(() => generationTasks.id, { onDelete: "cascade" }),
  aiSource: text("ai_source").notNull(),
  accountId: text("account_id"),
  cloudTaskId: text("cloud_task_id"),
  attempt: integer("attempt").notNull().default(1),
  approvedMicroUsd: bigint("approved_micro_usd", { mode: "number" }),
  submission: jsonb("submission").$type<{ type: string; request: unknown; metadata?: unknown }>(),
});

export const desktopRunRoutes = pgTable("desktop_run_routes", {
  runId: text("run_id").primaryKey(),
  aiSource: text("ai_source").$type<"cloud" | "byok">().notNull(),
  accountId: text("account_id"),
});
