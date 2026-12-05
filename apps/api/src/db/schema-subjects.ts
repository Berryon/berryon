import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

/**
 * Subjects (主体库) group reusable media references (AS07-AS10).
 * References are denormalized media descriptors so they can come from the canvas or the
 * asset library without coupling to either table; the routes validate URLs and ownership.
 */
export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_subjects_user_id").on(table.userId),
    index("idx_subjects_user_updated").on(table.userId, table.updatedAt),
  ],
);

export const subjectRefs = pgTable(
  "subject_refs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    mediaId: text("media_id").notNull(),
    url: text("url").notNull(),
    mediaType: text("media_type").notNull(),
    width: integer("width"),
    height: integer("height"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("idx_subject_refs_subject").on(table.subjectId, table.sortOrder)],
);
