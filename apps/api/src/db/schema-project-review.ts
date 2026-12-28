import type { ReviewAnchor, ReviewCamera } from "@repo/shared";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { projects, user } from "./schema";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
export const projectReviewLinks = pgTable("project_review_links", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  token: text("token").notNull(),
});
export const projectReviewMembers = pgTable(
  "project_review_members",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index("project_review_members_user_idx").on(t.userId),
  ],
);
export const projectReviewInvitations = pgTable(
  "project_review_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    status: text("status").$type<"pending" | "sent" | "failed">().notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("project_review_invitation_email_idx").on(t.projectId, t.email),
    index("project_review_invitation_lookup_idx").on(t.email),
  ],
);
export const projectReviewThreads = pgTable(
  "project_review_threads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    anchor: jsonb("anchor").$type<ReviewAnchor>().notNull(),
    resolved: boolean("resolved").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("project_review_threads_project_idx").on(t.projectId),
    index("project_review_threads_project_created_idx").on(t.projectId, t.createdAt),
  ],
);
export const projectReviewComments = pgTable(
  "project_review_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => projectReviewThreads.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientMutationId: uuid("client_mutation_id").notNull(),
    body: text("body").notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("project_review_comments_mutation_idx").on(t.authorId, t.clientMutationId),
    index("project_review_comments_thread_idx").on(t.threadId),
    index("project_review_comments_thread_created_idx").on(t.threadId, t.createdAt),
  ],
);
export const projectReviewPresence = pgTable(
  "project_review_presence",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    camera: jsonb("camera").$type<ReviewCamera>(),
    // Link hash permits immediate filtering after reset without treating presence as authorization.
    linkHash: text("link_hash"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.connectionId] }),
    index("project_review_presence_expiry_idx").on(t.projectId, t.expiresAt),
  ],
);

export const flowShareLinks = pgTable("flow_share_links", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  token: text("token").notNull(),
  allowCopy: boolean("allow_copy").notNull().default(false),
});

export const flowShareCopies = pgTable(
  "flow_share_copies",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    mutationId: uuid("mutation_id").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tokenHash, t.mutationId] })],
);
