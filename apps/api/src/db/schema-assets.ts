import { relations, sql } from "drizzle-orm";
import {
  bigint,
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
import { user } from "./schema";
import { teams } from "./schema-teams";

/**
 * Asset folders for organizing user assets
 * Nested folders use owner-scoped parent references validated by folder routes.
 */
export const assetFolders = pgTable(
  "asset_folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // NULL = personal folder; set = folder inside that team's shared library.
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    parentId: uuid("parent_id"), // NULL represents the root.
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_asset_folders_user_id").on(table.userId),
    index("idx_asset_folders_team_id").on(table.teamId),
  ],
);

/**
 * User asset library
 * Stores images, videos, audio files, and prompt text — fully decoupled from canvas content
 */
export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // NULL = personal asset; set = asset inside that team's shared library.
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    // 'image' | 'video' | 'audio' | 'prompt' (client-validated against shared ASSET_TYPES)
    type: text("type").notNull(),
    title: text("title").notNull(),
    // Assets belong to one folder; folders may be nested.
    folderId: uuid("folder_id").references(() => assetFolders.id, { onDelete: "set null" }),
    // Favorites are cross-folder and independent of folderId (null = unfiled).
    isFavorite: boolean("is_favorite").notNull().default(false),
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
    // SHA-256 of uploaded bytes; NULL for prompts/legacy rows. Unique per owner so a
    // re-upload of identical bytes can reuse the existing asset instead of duplicating storage.
    contentHash: text("content_hash"),
    // Source tracing (optional)
    sourceAiImageId: uuid("source_ai_image_id"),
    // Lifecycle
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_assets_team_folder").on(table.teamId, table.folderId),
    index("idx_assets_user_folder").on(table.userId, table.folderId),
    index("idx_assets_user_type").on(table.userId, table.type),
    index("idx_assets_personal_created")
      .on(table.userId, table.createdAt.desc(), table.id.desc())
      .where(sql`${table.teamId} IS NULL`),
    index("idx_assets_team_created")
      .on(table.teamId, table.createdAt.desc(), table.id.desc())
      .where(sql`${table.teamId} IS NOT NULL`),
    index("idx_assets_user_folder_created").on(
      table.userId,
      table.folderId,
      table.createdAt.desc(),
      table.id.desc(),
    ),
    uniqueIndex("assets_user_content_hash_idx")
      .on(table.userId, table.contentHash)
      .where(sql`${table.contentHash} is not null`),
    index("idx_assets_thumbnail_r2_key")
      .on(table.thumbnailR2Key)
      .where(sql`${table.thumbnailR2Key} IS NOT NULL`),
  ],
);

export const assetCopyReceipts = pgTable(
  "asset_copy_receipts",
  {
    copyId: uuid("copy_id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Keep the operation binding when its source, destination folder, or copied asset is deleted.
    sourceAssetId: uuid("source_asset_id").notNull(),
    folderId: uuid("folder_id"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_asset_copy_receipts_user_id").on(table.userId)],
);

export const assetFolderCopyReceipts = pgTable(
  "asset_folder_copy_receipts",
  {
    copyId: uuid("copy_id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // The copied root uses copyId; keep its binding after any source or copy is deleted.
    sourceFolderId: uuid("source_folder_id").notNull(),
    parentId: uuid("parent_id"),
    folderCount: integer("folder_count").notNull(),
    assetCount: integer("asset_count").notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_asset_folder_copy_receipts_user_id").on(table.userId)],
);

export const assetFolderDeleteReceipts = pgTable(
  "asset_folder_delete_receipts",
  {
    folderId: uuid("folder_id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Retain cleanup keys through an object-store failure or an interrupted browser request.
    objectKeys: jsonb("object_keys").$type<string[]>().notNull(),
    folderCount: integer("folder_count").notNull(),
    assetCount: integer("asset_count").notNull(),
    cleanedAt: timestamp("cleaned_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_asset_folder_delete_receipts_user_id").on(table.userId)],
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
