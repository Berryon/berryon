import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { aiImages, generationTasks, projects, user } from "./schema";

export const exploreWorks = pgTable(
  "explore_works",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category"),
    tags: text("tags").array().notNull().default(sql`ARRAY[]::text[]`),
    coverAssetId: uuid("cover_asset_id"),
    isPublic: boolean("is_public").notNull().default(true),
    promptVisibility: text("prompt_visibility").notNull().default("public"),
    referencesVisibility: text("references_visibility").notNull().default("hidden"),
    remixAllowed: boolean("remix_allowed").notNull().default(true),
    deletedAt: timestamp("deleted_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("explore_works_public_updated_idx").on(table.isPublic, table.updatedAt),
    index("explore_works_user_idx").on(table.userId),
    index("explore_works_project_idx").on(table.projectId),
  ],
);

export const exploreAssets = pgTable(
  "explore_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workId: uuid("work_id")
      .notNull()
      .references(() => exploreWorks.id, { onDelete: "cascade" }),
    generationTaskId: uuid("generation_task_id")
      .notNull()
      .references(() => generationTasks.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => aiImages.id, { onDelete: "cascade" }),
    mediaType: text("media_type").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    title: text("title"),
    promptSnapshot: text("prompt_snapshot"),
    requestPayloadSnapshot: jsonb("request_payload_snapshot"),
    provider: text("provider").notNull(),
    providerModel: text("provider_model").notNull(),
    resultUrlSnapshot: text("result_url_snapshot").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    duration: integer("duration"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("explore_assets_work_sort_idx").on(table.workId, table.sortOrder),
    uniqueIndex("explore_assets_work_media_unique").on(table.workId, table.mediaId),
  ],
);

export const exploreWorksRelations = relations(exploreWorks, ({ one, many }) => ({
  user: one(user, {
    fields: [exploreWorks.userId],
    references: [user.id],
  }),
  project: one(projects, {
    fields: [exploreWorks.projectId],
    references: [projects.id],
  }),
  assets: many(exploreAssets),
}));

export const exploreAssetsRelations = relations(exploreAssets, ({ one }) => ({
  work: one(exploreWorks, {
    fields: [exploreAssets.workId],
    references: [exploreWorks.id],
  }),
  task: one(generationTasks, {
    fields: [exploreAssets.generationTaskId],
    references: [generationTasks.id],
  }),
  media: one(aiImages, {
    fields: [exploreAssets.mediaId],
    references: [aiImages.id],
  }),
}));
