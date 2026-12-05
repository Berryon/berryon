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

export const exploreCategories = pgTable(
  "explore_categories",
  {
    slug: text("slug").primaryKey(),
    labelZh: text("label_zh").notNull(),
    labelEn: text("label_en").notNull(),
    descriptionZh: text("description_zh"),
    descriptionEn: text("description_en"),
    sortOrder: integer("sort_order").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("explore_categories_active_sort_idx").on(table.isActive, table.sortOrder)],
);

export const exploreWorks = pgTable(
  "explore_works",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category"),
    publicCategorySlug: text("public_category_slug").references(() => exploreCategories.slug, {
      onDelete: "set null",
    }),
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
    index("explore_works_public_category_updated_idx").on(
      table.publicCategorySlug,
      table.updatedAt,
    ),
    index("explore_works_live_updated_idx")
      .on(table.updatedAt.desc(), table.id.desc())
      .where(sql`${table.isPublic} = true AND ${table.deletedAt} IS NULL`),
    index("explore_works_live_cat_updated_idx")
      .on(table.publicCategorySlug, table.updatedAt.desc(), table.id.desc())
      .where(sql`${table.isPublic} = true AND ${table.deletedAt} IS NULL`),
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
    generationTaskId: uuid("generation_task_id").references(() => generationTasks.id, {
      onDelete: "set null",
    }),
    mediaId: uuid("media_id").references(() => aiImages.id, { onDelete: "set null" }),
    mediaType: text("media_type").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    title: text("title"),
    promptSnapshot: text("prompt_snapshot"),
    requestPayloadSnapshot: jsonb("request_payload_snapshot"),
    provider: text("provider").notNull(),
    providerModel: text("provider_model").notNull(),
    r2Key: text("r2_key").notNull(),
    resultUrlSnapshot: text("result_url_snapshot").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    duration: integer("duration"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("explore_assets_r2_key_idx").on(table.r2Key),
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
  publicCategory: one(exploreCategories, {
    fields: [exploreWorks.publicCategorySlug],
    references: [exploreCategories.slug],
  }),
  assets: many(exploreAssets),
}));

export const exploreCategoriesRelations = relations(exploreCategories, ({ many }) => ({
  works: many(exploreWorks),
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
