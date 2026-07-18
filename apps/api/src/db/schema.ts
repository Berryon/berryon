import type {
  AgentMessageSegment,
  GenerationTaskRequestPayload,
  GenerationTaskResult,
  PlanTier,
  SubscriptionBillingInterval,
  SubscriptionStatus,
} from "@repo/shared";
import { relations, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  json,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
export * from "./schema-assets";
export * from "./schema-agent-runtime";
export * from "./schema-moodboards";
export * from "./schema-payment-notifications";
export * from "./schema-reward-events";
import { assetFolders, assets } from "./schema-assets";
import { moodboards } from "./schema-moodboards";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  handle: text("handle").unique(),
  bio: text("bio"),
  website: text("website"),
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
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});
export const session = pgTable("session", {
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
});
export const account = pgTable("account", {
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
});
// Verification tokens table — email verification, managed by Better Auth
export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});
export const posts = pgTable("posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

// Orders table — credit purchase transactions
export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  packageId: text("package_id").notNull(),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull().default("usd"),
  credits: integer("credits").notNull(),
  status: text("status").notNull().default("pending"),
  stripeSessionId: text("stripe_session_id").notNull().unique(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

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

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  // tldraw canvas state stored as JSON
  canvasData: json("canvas_data").notNull().default([]),
  // Optional preview thumbnail (R2 URL)
  thumbnail: text("thumbnail"),
  isPublic: boolean("is_public").notNull().default(false),
  // Soft delete support
  deletedAt: timestamp("deleted_at", { mode: "date", withTimezone: true }),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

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
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    fileSize: integer("file_size").notNull(),
    mimeType: text("mime_type").notNull().default("image/png"),
    duration: integer("duration"),
    creditsUsed: integer("credits_used").notNull().default(0),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    status: text("status").notNull().default("completed"),
    error: text("error"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ai_images_project_media_created_idx")
      .on(t.userId, t.projectId, t.createdAt, t.id)
      .where(
        sql`${t.status} = 'completed' AND ${t.mediaType} IN ('image', 'video') AND ${t.r2Url} <> '' AND ${t.width} > 0 AND ${t.height} > 0`,
      ),
  ],
);

export const generationTaskTypeEnum = pgEnum("generation_task_type", [
  "image_generate",
  "video_generate",
  "video_edit",
]);

export const generationTaskStatusEnum = pgEnum("generation_task_status", [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);

export const generationTaskCreditsReservationStatusEnum = pgEnum(
  "generation_task_credits_reservation_status",
  ["pending", "reserved", "consumed", "refunded", "failed"],
);

export const generationTasks = pgTable(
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
    creditsReserved: integer("credits_reserved").notNull().default(0),
    creditsFromDaily: integer("credits_from_daily").notNull().default(0),
    creditsFromSubscription: integer("credits_from_subscription").notNull().default(0),
    creditsFromPermanent: integer("credits_from_permanent").notNull().default(0),
    creditsReservationStatus: generationTaskCreditsReservationStatusEnum(
      "credits_reservation_status",
    )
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
    heartbeatAt: timestamp("heartbeat_at", { mode: "date", withTimezone: true }),
    deletedAt: timestamp("deleted_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("generation_tasks_dequeue_idx")
      .on(t.priority, t.nextAttemptAt, t.createdAt)
      .where(sql`${t.status} = 'queued'`),
    index("generation_tasks_project_status_idx").on(t.projectId, t.status, t.createdAt),
    index("generation_tasks_user_project_updated_idx")
      .on(t.userId, t.projectId, t.updatedAt, t.id)
      .where(sql`${t.deletedAt} IS NULL`),
    index("generation_tasks_provider_request_id_idx").on(t.provider, t.providerRequestId),
    uniqueIndex("generation_tasks_provider_task_id_unique").on(t.providerTaskId),
    check(
      "generation_tasks_request_payload_object_check",
      sql`jsonb_typeof(${t.requestPayload}) = 'object'`,
    ),
  ],
);

export const aiUsageHistory = pgTable("ai_usage_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  imageId: uuid("image_id").references(() => aiImages.id, { onDelete: "set null" }),
  operation: text("operation").notNull(), // text-to-image, image-upscale, background-remove
  model: text("model").notNull(),
  provider: text("provider").notNull().default("vertex-ai"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  creditsCharged: integer("credits_charged").notNull(),
  durationMs: integer("duration_ms"),
  success: boolean("success").notNull(),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const creditRecords = pgTable("credit_records", {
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
});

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

export const referrals = pgTable("referrals", {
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
});

export const agentMessages = pgTable("agent_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // "user" | "assistant"
  content: json("content").notNull().$type<AgentMessageSegment[]>(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const userRelations = relations(user, ({ many }) => ({
  posts: many(posts),
  sessions: many(session),
  accounts: many(account),
  orders: many(orders),
  projects: many(projects),
  aiImages: many(aiImages),
  aiUsageHistory: many(aiUsageHistory),
  creditRecords: many(creditRecords),
  feedback: many(feedback),
  agentMessages: many(agentMessages),
  assets: many(assets),
  assetFolders: many(assetFolders),
  moodboards: many(moodboards),
}));
export const postsRelations = relations(posts, ({ one }) => ({
  user: one(user, {
    fields: [posts.userId],
    references: [user.id],
  }),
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
export * from "./schema-explore";
