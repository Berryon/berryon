import { relations, sql } from "drizzle-orm";
import {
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
import { assets } from "./schema-assets";

export const moodboards = pgTable(
  "moodboards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    tags: jsonb("tags").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    styleSummary: text("style_summary").notNull().default(""),
    coverAssetId: uuid("cover_asset_id").references(() => assets.id, { onDelete: "set null" }),
    deletedAt: timestamp("deleted_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_moodboards_user_updated").on(table.userId, table.updatedAt, table.id),
    index("idx_moodboards_user_deleted").on(table.userId, table.deletedAt),
  ],
);

export const moodboardItems = pgTable(
  "moodboard_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    moodboardId: uuid("moodboard_id")
      .notNull()
      .references(() => moodboards.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    note: text("note").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_moodboard_items_board_sort").on(table.moodboardId, table.sortOrder),
    uniqueIndex("idx_moodboard_items_board_asset_unique").on(table.moodboardId, table.assetId),
  ],
);

export const moodboardsRelations = relations(moodboards, ({ one, many }) => ({
  user: one(user, {
    fields: [moodboards.userId],
    references: [user.id],
  }),
  coverAsset: one(assets, {
    fields: [moodboards.coverAssetId],
    references: [assets.id],
  }),
  items: many(moodboardItems),
}));

export const moodboardItemsRelations = relations(moodboardItems, ({ one }) => ({
  moodboard: one(moodboards, {
    fields: [moodboardItems.moodboardId],
    references: [moodboards.id],
  }),
  asset: one(assets, {
    fields: [moodboardItems.assetId],
    references: [assets.id],
  }),
}));
