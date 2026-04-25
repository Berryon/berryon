import { relations } from "drizzle-orm";
import { bigint, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

/**
 * Asset folders for organizing user assets
 * One level only (no nesting in MVP) — parentId reserved for future use
 */
export const assetFolders = pgTable(
  "asset_folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    parentId: uuid("parent_id"), // reserved for future nesting, always NULL in MVP
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_asset_folders_user_id").on(table.userId)],
);

/**
 * User asset library
 * Stores images, videos, and prompt text — fully decoupled from canvas content
 */
export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // 'image' | 'video' | 'prompt'
    type: text("type").notNull(),
    title: text("title").notNull(),
    // Folder organization (one level, no nesting)
    folderId: uuid("folder_id").references(() => assetFolders.id, { onDelete: "set null" }),
    // Media storage (null for prompts)
    r2Key: text("r2_key").unique(),
    r2Url: text("r2_url"),
    thumbnailR2Key: text("thumbnail_r2_key"),
    thumbnailR2Url: text("thumbnail_r2_url"),
    mimeType: text("mime_type"),
    width: integer("width"),
    height: integer("height"),
    duration: integer("duration"), // video duration in seconds
    // Content (prompts only)
    content: text("content"),
    // Universal — bytes; for prompts = byte length of content
    fileSize: bigint("file_size", { mode: "number" }).notNull(),
    // Source tracing (optional)
    sourceAiImageId: uuid("source_ai_image_id"),
    // Lifecycle
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_assets_user_id").on(table.userId),
    index("idx_assets_user_folder").on(table.userId, table.folderId),
    index("idx_assets_user_type").on(table.userId, table.type),
  ],
);

/**
 * Aggregated storage usage cache per user
 * Updated atomically on asset create/delete to avoid SUM(file_size) scans
 */
export const userStorageUsage = pgTable("user_storage_usage", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  totalBytes: bigint("total_bytes", { mode: "number" }).notNull().default(0),
  imageCount: integer("image_count").notNull().default(0),
  videoCount: integer("video_count").notNull().default(0),
  promptCount: integer("prompt_count").notNull().default(0),
  canvasUploadBytes: bigint("canvas_upload_bytes", { mode: "number" }).notNull().default(0),
  canvasUploadCount: integer("canvas_upload_count").notNull().default(0),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const assetFoldersRelations = relations(assetFolders, ({ one, many }) => ({
  user: one(user, {
    fields: [assetFolders.userId],
    references: [user.id],
  }),
  assets: many(assets),
}));

export const assetsRelations = relations(assets, ({ one }) => ({
  user: one(user, {
    fields: [assets.userId],
    references: [user.id],
  }),
  folder: one(assetFolders, {
    fields: [assets.folderId],
    references: [assetFolders.id],
  }),
}));
